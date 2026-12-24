// WAR OF THE KINGS — official site logic.
// FREE 750 public mint on OpenSea (cap 2/wallet) + TEAM KEEP 250 already
// minted to Wallet 2. Total supply 1,000. Minting happens on OpenSea.
(function () {
  "use strict";
  var cfg = window.WOTK_CONFIG || {};
  var $ = function (id) { return document.getElementById(id); };
  var els = {
    opensea: $("opensea-link"),
    cdLabel: $("countdown-label"), cdDays: $("cd-days"), cdHours: $("cd-hours"),
    cdMins: $("cd-mins"), cdSecs: $("cd-secs"),
    phaseBadge: $("phase-badge"), supplyText: $("supply-text"), supplyFill: $("supply-fill"),
    contractLine: $("contract-line"), walletLine: $("wallet-line"),
    mintFree: $("mint-free-btn"), freeStatus: $("free-status"), freeRemaining: $("free-remaining"),
    txStatus: $("tx-status"),
    preregCount: $("prereg-count"), preregForm: $("prereg-form"),
    preregWallet: $("prereg-wallet"), preregEmail: $("prereg-email"),
    preregUseWallet: $("prereg-use-wallet"), preregSubmit: $("prereg-submit"), preregSign: $("prereg-sign"),
    preregStatus: $("prereg-status")
  };
  var state = { account: null, chainId: null, busy: false, minted: null, preregSig: null };
  var FREE = cfg.freeSupply || 750, KEEP = cfg.teamKeep || 250, TOTAL = cfg.totalSupply || 1000;
  var opensAt = new Date(cfg.mintOpensAt || "2026-12-24T11:00:00Z").getTime();
  function shortAddr(a) { return a ? a.slice(0, 6) + "\u2026" + a.slice(-4) : ""; }
  function pad2(n) { return String(n).padStart(2, "0"); }
  function setTxStatus(msg, kind) {
    els.txStatus.className = "tx-status" + (kind ? " " + kind : "");
    els.txStatus.textContent = msg;
  }
  function setPreregStatus(msg, kind) {
    els.preregStatus.className = "prereg-status" + (kind ? " " + kind : "");
    els.preregStatus.textContent = msg;
  }
  function tickCountdown() {
    var diff = opensAt - Date.now();
    if (diff <= 0) {
      els.cdDays.textContent = "0"; els.cdHours.textContent = "00";
      els.cdMins.textContent = "00"; els.cdSecs.textContent = "00";
      els.cdLabel.textContent = "Free mint is open on OpenSea \u2014 max 2 heroes per wallet.";
      return;
    }
    var s = Math.floor(diff / 1000);
    els.cdDays.textContent = String(Math.floor(s / 86400));
    els.cdHours.textContent = pad2(Math.floor((s % 86400) / 3600));
    els.cdMins.textContent = pad2(Math.floor((s % 3600) / 60));
    els.cdSecs.textContent = pad2(s % 60);
  }
  tickCountdown(); setInterval(tickCountdown, 1000);
  if (cfg.openSeaUrl && els.opensea) {
    els.opensea.href = cfg.openSeaUrl;
    els.opensea.target = "_blank"; els.opensea.rel = "noopener";
    els.opensea.textContent = "OpenSea";
    els.opensea.classList.remove("is-pending");
    els.opensea.removeAttribute("aria-disabled");
  }
  var rpcId = 0;
  function refreshSupply() {
    if (!cfg.contractAddress || !cfg.rpcUrl) { render(); return; }
    fetch(cfg.rpcUrl, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method: "eth_call",
        params: [{ to: cfg.contractAddress, data: (cfg.selectors || {}).totalSupply || "0x18160ddd" }, "latest"] })
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.result && j.result !== "0x") state.minted = Number(BigInt(j.result));
      render();
    }).catch(function () { render(); });
  }
  function render() {
    var live = Date.now() >= opensAt;
    var freeMinted = state.minted === null ? null : Math.max(0, Math.min(FREE, state.minted - KEEP));
    var freeRem = freeMinted === null ? FREE : FREE - freeMinted;
    els.phaseBadge.textContent = live ? (freeRem > 0 ? "Free mint live on OpenSea" : "Free mint sold out") : "Free mint opens Dec 24, 18:00 WIB";
    els.phaseBadge.className = "phase-badge" + (live && freeRem > 0 ? " live-free" : "");
    els.freeStatus.textContent = live ? (freeRem > 0 ? "Active" : "Sold out") : "Opens 18:00 WIB";
    els.freeStatus.className = "mint-status" + (live && freeRem > 0 ? " active" : " locked");
    els.freeRemaining.textContent = freeRem.toLocaleString("en-US") + " / " + FREE.toLocaleString("en-US") + " remaining" +
      (freeMinted === null ? "" : " \u00b7 " + freeMinted.toLocaleString("en-US") + " minted");
    if (state.minted !== null) {
      els.supplyText.textContent = state.minted.toLocaleString("en-US") + " / " + TOTAL.toLocaleString("en-US") + " minted";
      els.supplyFill.style.width = Math.min(100, (state.minted / TOTAL) * 100) + "%";
    } else {
      els.supplyText.textContent = "Supply " + TOTAL.toLocaleString("en-US");
      els.supplyFill.style.width = "0%";
    }
    if (cfg.contractAddress) {
      els.contractLine.hidden = false;
      els.contractLine.textContent = "Contract: " + cfg.contractAddress;
    }
    document.querySelectorAll(".connect-wallet-btn").forEach(function (b) {
      b.textContent = state.account ? shortAddr(state.account) : "Connect Wallet";
    });
    if (state.account && (!els.preregWallet.value || els.preregWallet.dataset.autofill === "1")) {
      els.preregWallet.value = state.account;
      els.preregWallet.dataset.autofill = "1";
    }
    els.preregUseWallet.hidden = !state.account;
    if (!state.account) {
      els.walletLine.textContent = window.ethereum ? "Wallet not connected" : "No wallet detected \u2014 install a wallet such as MetaMask to mint.";
    } else if (state.chainId !== null && state.chainId !== cfg.chainId) {
      els.walletLine.textContent = "Connected " + shortAddr(state.account) + " \u2014 wrong network, switch to " + (cfg.chainName || "Robinhood Chain") + " (" + cfg.chainId + ").";
    } else {
      els.walletLine.textContent = "Connected " + shortAddr(state.account) + " on " + (cfg.chainName || "Robinhood Chain") + ".";
    }
    els.mintFree.textContent = live ? "Mint Free on OpenSea \u00b7 2 per wallet" : "Mint opens Dec 24, 18:00 WIB";
    els.mintFree.disabled = !live || freeRem === 0;
  }
  function ensureChain() {
    return window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: cfg.chainIdHex }] })
      .catch(function (err) {
        if (err && err.code === 4902) {
          return window.ethereum.request({ method: "wallet_addEthereumChain", params: [{
            chainId: cfg.chainIdHex, chainName: cfg.chainName || "Robinhood Chain",
            nativeCurrency: cfg.nativeCurrency || { name: "Ether", symbol: "ETH", decimals: 18 },
            rpcUrls: [cfg.rpcUrl]
          }] });
        }
        throw err;
      });
  }
  function syncWallet() {
    if (!window.ethereum) { render(); return Promise.resolve(); }
    return Promise.all([
      window.ethereum.request({ method: "eth_accounts" }).catch(function () { return []; }),
      window.ethereum.request({ method: "eth_chainId" }).catch(function () { return null; })
    ]).then(function (vals) {
      state.account = vals[0] && vals[0][0] ? vals[0][0] : null;
      state.chainId = vals[1] ? parseInt(vals[1], 16) : null;
      render();
    });
  }
  function connectWallet() {
    if (!window.ethereum) {
      setTxStatus("No wallet found in this browser. Install a wallet such as MetaMask, then reload this page.", "err");
      return;
    }
    state.busy = true; render();
    window.ethereum.request({ method: "eth_requestAccounts" })
      .then(function () { return ensureChain(); })
      .then(function () { return syncWallet(); })
      .then(function () { setTxStatus("Wallet connected on " + (cfg.chainName || "Robinhood Chain") + ".", "ok"); })
      .catch(function (err) {
        setTxStatus("Wallet connection failed: " + (err && err.message ? err.message : err), "err");
        return syncWallet();
      })
      .then(function () { state.busy = false; render(); });
  }
  document.querySelectorAll(".connect-wallet-btn").forEach(function (b) {
    b.addEventListener("click", connectWallet);
  });
  if (window.ethereum && window.ethereum.on) {
    window.ethereum.on("accountsChanged", function () { syncWallet(); });
    window.ethereum.on("chainChanged", function () { syncWallet(); });
  }
  els.mintFree.addEventListener("click", function () {
    if (cfg.openSeaUrl) window.open(cfg.openSeaUrl, "_blank");
  });
  /* ---------------- pre-register ----------------
     API contract (backend built separately):
       GET  {preregisterApiUrl}                  -> {count}
       POST {preregisterApiUrl} {wallet, email}  -> {ok, count, duplicate?}   */
  var preregUrl = (cfg.preregisterApiUrl || "").replace(/\/$/, "");
  function showPreregCount(count) {
    if (typeof count === "number" && isFinite(count)) {
      els.preregCount.textContent = "Registered heroes: " + count.toLocaleString("en-US");
    }
  }
  function loadPreregCount() {
    if (!preregUrl) {
      els.preregCount.textContent = "Registered heroes: —";
      setPreregStatus("Pre-registration is not open yet. Please check back soon.", "warn");
      return;
    }
    fetch(preregUrl, { method: "GET", headers: { "accept": "application/json" } })
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .then(function (j) { showPreregCount(j && j.count); })
      .catch(function () {
        els.preregCount.textContent = "Registered heroes: —";
        setPreregStatus("Could not load the registration count right now. You can still try to register below.", "warn");
      });
  }
  els.preregUseWallet.addEventListener("click", function () {
    if (state.account) {
      els.preregWallet.value = state.account;
      els.preregWallet.classList.remove("invalid");
      setPreregStatus("", "");
    }
  });
  function utf8Hex(str) {
    var bytes = new TextEncoder().encode(str), hex = "0x";
    bytes.forEach(function (b) { hex += b.toString(16).padStart(2, "0"); });
    return hex;
  }
  els.preregSign.addEventListener("click", function () {
    if (!window.ethereum) {
      setPreregStatus("No wallet found in this browser. Install a wallet such as MetaMask, then reload.", "err");
      return;
    }
    var doSign = function () {
      if (!state.account) { setPreregStatus("Connect your wallet first.", "warn"); return; }
      var message = "WAR OF THE KINGS pre-register\nWallet: " + state.account +
        "\nGame release: December 31, 2026" +
        "\nThis signature is free and is not a transaction.";
      setPreregStatus("Check the free signature request in your wallet…", "warn");
      window.ethereum.request({ method: "personal_sign", params: [utf8Hex(message), state.account] })
        .then(function (signature) {
          state.preregSig = { wallet: state.account, message: message, signature: signature };
          els.preregWallet.value = state.account;
          els.preregWallet.dataset.autofill = "1";
          if (!preregUrl) {
            setPreregStatus("Signature created in your wallet, but pre-registration is not open yet, so nothing was sent or saved. Please check back soon.", "warn");
          } else {
            setPreregStatus("Signed. Now press Pre-Register to send your registration.", "ok");
          }
        })
        .catch(function (err) {
          var msg = err && err.message ? err.message : String(err);
          if (err && err.code === 4001) msg = "Signature rejected in wallet. Nothing was sent.";
          setPreregStatus("Signing failed: " + msg, "err");
        });
    };
    if (state.account) { doSign(); }
    else {
      window.ethereum.request({ method: "eth_requestAccounts" })
        .then(function () { return syncWallet(); })
        .then(doSign)
        .catch(function (err) {
          setPreregStatus("Wallet connection failed: " + (err && err.message ? err.message : err), "err");
        });
    }
  });
  els.preregForm.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var wallet = els.preregWallet.value.trim();
    var email = els.preregEmail.value.trim();
    els.preregWallet.classList.remove("invalid");
    els.preregEmail.classList.remove("invalid");
    if (!/^0x[0-9a-fA-F]{40}$/.test(wallet)) {
      els.preregWallet.classList.add("invalid");
      setPreregStatus("Enter a valid wallet address: 0x followed by 40 hex characters.", "err");
      els.preregWallet.focus();
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      els.preregEmail.classList.add("invalid");
      setPreregStatus("That email does not look valid. Fix it, or leave the email field empty.", "err");
      els.preregEmail.focus();
      return;
    }
    if (!preregUrl) {
      setPreregStatus("Pre-registration is not open yet, so nothing was sent. Please check back soon.", "warn");
      return;
    }
    els.preregSubmit.disabled = true;
    setPreregStatus("Registering…", "warn");
    fetch(preregUrl, {
      method: "POST",
      headers: { "content-type": "application/json", "accept": "application/json" },
      body: JSON.stringify({
        wallet: wallet, email: email || null,
        message: state.preregSig && state.preregSig.wallet.toLowerCase() === wallet.toLowerCase() ? state.preregSig.message : null,
        signature: state.preregSig && state.preregSig.wallet.toLowerCase() === wallet.toLowerCase() ? state.preregSig.signature : null
      })
    }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (j) {
        if (!r.ok && !(j && j.duplicate)) {
          throw new Error("server responded HTTP " + r.status);
        }
        return j || {};
      });
    }).then(function (j) {
      showPreregCount(j.count);
      if (j.duplicate) {
        setPreregStatus("This wallet is already registered. One registration per wallet — you are on the list.", "warn");
      } else if (j.ok) {
        setPreregStatus("You are pre-registered for the game launch. Reminder: this does not guarantee a free mint.", "ok");
      } else {
        setPreregStatus("Registration was not confirmed by the server. Please try again.", "err");
      }
    }).catch(function (err) {
      setPreregStatus("Registration failed (" + (err && err.message ? err.message : "network error") +
        "). Nothing was saved — please try again.", "err");
    }).then(function () { els.preregSubmit.disabled = false; });
  });

  /* ---------------- init ---------------- */
  render();
  syncWallet();
  refreshSupply();
  loadPreregCount();
  setInterval(refreshSupply, 15000);
  setInterval(render, 30000);
})();

/* Dynamic layer: petals, parallax, scroll reveal, countdown tick.
   Lightweight, pointer-events none, respects reduced motion. */
(function () {
  "use strict";
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // scroll reveal
  var targets = document.querySelectorAll(".section, .mint-card, .pillar, .tier-card, .hero-art, .alloc-table, .prereg-panel");
  if ("IntersectionObserver" in window && !reduced) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
      });
    }, { threshold: 0.12 });
    targets.forEach(function (el) { el.classList.add("reveal"); io.observe(el); });
  }
  // countdown second tick
  var secs = document.getElementById("cd-secs");
  if (secs && !reduced) {
    var last = secs.textContent;
    setInterval(function () {
      if (secs.textContent !== last) {
        last = secs.textContent;
        var cell = secs.closest(".cd-cell");
        if (cell) { cell.classList.remove("tick"); void cell.offsetWidth; cell.classList.add("tick"); }
      }
    }, 250);
  }
  if (reduced) return;
  // hero parallax (scroll, rAF-throttled)
  var img = document.querySelector(".banner-img");
  var ticking = false;
  function parallax() {
    ticking = false;
    if (!img) return;
    var y = window.scrollY || 0;
    if (y < 900) img.style.transform = "scale(1.06) translateY(" + (y * 0.14) + "px)";
  }
  window.addEventListener("scroll", function () {
    if (!ticking) { ticking = true; requestAnimationFrame(parallax); }
  }, { passive: true });
  parallax();
  // falling petals over the banner (canvas, ~26 particles)
  var hero = document.querySelector(".banner-hero");
  if (!hero || !window.CanvasRenderingContext2D) return;
  var canvas = document.createElement("canvas");
  canvas.id = "petals"; canvas.setAttribute("aria-hidden", "true");
  hero.appendChild(canvas);
  var ctx = canvas.getContext("2d");
  var W = 0, H = 0, petals = [], running = true;
  function resize() {
    W = canvas.width = hero.clientWidth;
    H = canvas.height = hero.clientHeight;
  }
  resize();
  window.addEventListener("resize", resize);
  for (var i = 0; i < 26; i++) {
    petals.push({
      x: Math.random(), y: Math.random(), r: 2 + Math.random() * 4,
      vy: 0.25 + Math.random() * 0.55, sway: Math.random() * Math.PI * 2,
      rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.02,
      gold: Math.random() < 0.35
    });
  }
  function frame(t) {
    if (!running) return;
    ctx.clearRect(0, 0, W, H);
    petals.forEach(function (p) {
      p.y += p.vy / Math.max(H, 1) * 2.2;
      p.sway += 0.008; p.rot += p.vr;
      if (p.y > 1.05) { p.y = -0.05; p.x = Math.random(); }
      var x = p.x * W + Math.sin(p.sway) * 18, y = p.y * H;
      ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot);
      ctx.fillStyle = p.gold ? "rgba(232,195,122,.85)" : "rgba(255,205,220,.8)";
      ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      var vis = entries[0].isIntersecting;
      if (vis && !running) { running = true; requestAnimationFrame(frame); }
      if (!vis) running = false;
    }).observe(hero);
  }
})();
