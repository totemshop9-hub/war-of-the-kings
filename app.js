// WAR OF THE KINGS — mint site logic.
// No libraries: wallet via window.ethereum, contract reads via JSON-RPC eth_call,
// mint via eth_sendTransaction. All deployment-specific values live in config.js.
(function () {
  "use strict";
  var cfg = window.WOTK_CONFIG || {};
  var $ = function (id) { return document.getElementById(id); };

  var els = {
    connect: $("connect-btn"), opensea: $("opensea-link"),
    cdLabel: $("countdown-label"), cdDays: $("cd-days"), cdHours: $("cd-hours"),
    cdMins: $("cd-mins"), cdSecs: $("cd-secs"),
    phaseBadge: $("phase-badge"), supplyText: $("supply-text"), supplyFill: $("supply-fill"),
    contractLine: $("contract-line"), walletLine: $("wallet-line"),
    mintFree: $("mint-free-btn"), mintPaid: $("mint-paid-btn"),
    freeStatus: $("free-status"), freeRemaining: $("free-remaining"),
    reserveStatus: $("reserve-status"), reserveRemaining: $("reserve-remaining"),
    paidStatus: $("paid-status"), paidRemaining: $("paid-remaining"),
    qtyMinus: $("qty-minus"), qtyPlus: $("qty-plus"), qtyValue: $("qty-value"),
    txStatus: $("tx-status"),
    preregCount: $("prereg-count"), preregForm: $("prereg-form"),
    preregWallet: $("prereg-wallet"), preregEmail: $("prereg-email"),
    preregUseWallet: $("prereg-use-wallet"), preregSubmit: $("prereg-submit"), preregSign: $("prereg-sign"),
    preregStatus: $("prereg-status")
  };

  var state = {
    account: null, chainId: null, busy: false,
    phase: null,            // numeric phase from contract, null = unknown / no contract
    minted: null,           // totalSupply from contract
    maxSupply: cfg.totalSupply || 1000,
    paidPriceWei: null,     // BigInt, from paidPrice()/mintPrice()
    // Per-menu minted counts from reserveMinted()/freeMinted()/paidMinted();
    // null = unknown (no contract yet) -> card shows the full allocation.
    poolMinted: { free: null, reserve: null, paid: null },
    poolCap: {
      free: (cfg.allocations && cfg.allocations.free) || 600,
      reserve: (cfg.allocations && cfg.allocations.reserve) || 200,
      paid: (cfg.allocations && cfg.allocations.paid) || 200
    },
    qty: 1, preregSig: null
  };

  var hasContract = /^0x[0-9a-fA-F]{40}$/.test(cfg.contractAddress || "");
  var phaseValues = cfg.phaseValues || { closed: 0, free: 1, paid: 2, ended: 3 };

  /* ---------------- helpers ---------------- */
  function shortAddr(a) { return a ? a.slice(0, 6) + "…" + a.slice(-4) : ""; }
  function pad2(n) { return String(n).padStart(2, "0"); }
  function encodeUint(n) { return BigInt(n).toString(16).padStart(64, "0"); }
  function encodeAddress(a) { return a.toLowerCase().replace(/^0x/, "").padStart(64, "0"); }
  function decodeUint(hex) {
    if (!hex || hex === "0x") return null;
    try { return BigInt(hex); } catch (e) { return null; }
  }
  function formatEth(wei) {
    var neg = wei < 0n; if (neg) wei = -wei;
    var whole = wei / 1000000000000000000n;
    var frac = (wei % 1000000000000000000n).toString().padStart(18, "0").replace(/0+$/, "");
    return (neg ? "-" : "") + whole.toString() + (frac ? "." + frac.slice(0, 8) : "");
  }
  function setTxStatus(msg, kind, txHash) {
    els.txStatus.className = "tx-status" + (kind ? " " + kind : "");
    els.txStatus.textContent = "";
    els.txStatus.appendChild(document.createTextNode(msg));
    if (txHash) {
      els.txStatus.appendChild(document.createTextNode(" "));
      if (cfg.explorerBaseUrl) {
        var a = document.createElement("a");
        a.href = cfg.explorerBaseUrl.replace(/\/$/, "") + "/tx/" + txHash;
        a.target = "_blank"; a.rel = "noopener";
        a.textContent = "View transaction " + shortAddr(txHash);
        els.txStatus.appendChild(a);
      } else {
        els.txStatus.appendChild(document.createTextNode("Tx: " + txHash));
      }
    }
  }
  function setPreregStatus(msg, kind) {
    els.preregStatus.className = "prereg-status" + (kind ? " " + kind : "");
    els.preregStatus.textContent = msg;
  }

  /* ---------------- countdown ---------------- */
  var opensAt = new Date(cfg.mintOpensAt || "2026-12-24T11:00:00Z").getTime();
  function tickCountdown() {
    var diff = opensAt - Date.now();
    if (diff <= 0) {
      els.cdDays.textContent = "0"; els.cdHours.textContent = "00";
      els.cdMins.textContent = "00"; els.cdSecs.textContent = "00";
      els.cdLabel.textContent = "Free mint opening time reached — live phase is shown in the mint panel below.";
      return;
    }
    var s = Math.floor(diff / 1000);
    els.cdDays.textContent = String(Math.floor(s / 86400));
    els.cdHours.textContent = pad2(Math.floor((s % 86400) / 3600));
    els.cdMins.textContent = pad2(Math.floor((s % 3600) / 60));
    els.cdSecs.textContent = pad2(s % 60);
  }
  tickCountdown();
  setInterval(tickCountdown, 1000);

  /* ---------------- OpenSea link ---------------- */
  if (cfg.openSeaUrl) {
    els.opensea.href = cfg.openSeaUrl;
    els.opensea.target = "_blank"; els.opensea.rel = "noopener";
    els.opensea.textContent = "OpenSea";
    els.opensea.classList.remove("is-pending");
    els.opensea.removeAttribute("aria-disabled");
  }

  /* ---------------- JSON-RPC reads ---------------- */
  var rpcId = 0;
  function rpc(method, params) {
    return fetch(cfg.rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method: method, params: params })
    }).then(function (r) {
      if (!r.ok) throw new Error("RPC HTTP " + r.status);
      return r.json();
    }).then(function (j) {
      if (j.error) throw new Error(j.error.message || "RPC error");
      return j.result;
    });
  }
  function ethCall(data) {
    return rpc("eth_call", [{ to: cfg.contractAddress, data: data }, "latest"]);
  }
  function readUint(selector, argHex) {
    if (!selector) return Promise.resolve(null);
    return ethCall(selector + (argHex || "")).then(decodeUint).catch(function () { return null; });
  }

  function refreshContract() {
    if (!hasContract) { render(); return Promise.resolve(); }
    var sel = cfg.selectors || {};
    return Promise.all([
      readUint(sel.phase),
      readUint(sel.totalSupply),
      readUint(sel.maxSupply),
      readUint(sel.paidPrice).then(function (v) {
        return v !== null && v > 0n ? v : readUint(sel.mintPrice);
      }),
      readUint(sel.freeMinted),
      readUint(sel.reserveMinted),
      readUint(sel.paidMinted),
      readUint(sel.freeMax),
      readUint(sel.reserveMax),
      readUint(sel.paidMax)
    ]).then(function (vals) {
      if (vals[0] !== null) state.phase = Number(vals[0]);
      if (vals[1] !== null) state.minted = Number(vals[1]);
      if (vals[2] !== null && vals[2] > 0n) state.maxSupply = Number(vals[2]);
      if (vals[3] !== null && vals[3] > 0n) state.paidPriceWei = vals[3];
      if (vals[4] !== null) state.poolMinted.free = Number(vals[4]);
      if (vals[5] !== null) state.poolMinted.reserve = Number(vals[5]);
      if (vals[6] !== null) state.poolMinted.paid = Number(vals[6]);
      if (vals[7] !== null && vals[7] > 0n) state.poolCap.free = Number(vals[7]);
      if (vals[8] !== null && vals[8] > 0n) state.poolCap.reserve = Number(vals[8]);
      if (vals[9] !== null && vals[9] > 0n) state.poolCap.paid = Number(vals[9]);
      render();
    }).catch(function () { render(); });
  }

  /* ---------------- rendering ---------------- */
  function phaseName() {
    if (!hasContract) return "Not live yet";
    if (state.phase === phaseValues.free) return "Free mint live";
    if (state.phase === phaseValues.paid) return "Paid mint live";
    if (state.phase === phaseValues.ended) return "Mint ended";
    if (state.phase === phaseValues.closed) return "Mint closed";
    return "Checking phase…";
  }
  function poolRemaining(pool) {
    var minted = state.poolMinted[pool];
    if (minted === null) return null; // unknown -> show allocation
    return Math.max(0, state.poolCap[pool] - minted);
  }
  function renderPool(el, pool) {
    var cap = state.poolCap[pool], rem = poolRemaining(pool);
    el.textContent = (rem === null ? cap : rem).toLocaleString("en-US") + " / " +
      cap.toLocaleString("en-US") + " remaining" +
      (rem === null ? "" : " · " + state.poolMinted[pool].toLocaleString("en-US") + " minted");
  }
  function setStatus(el, text, kind) {
    el.textContent = text;
    el.className = "mint-status" + (kind ? " " + kind : "");
  }
  function renderPools() {
    renderPool(els.freeRemaining, "free");
    renderPool(els.reserveRemaining, "reserve");
    renderPool(els.paidRemaining, "paid");
    var freeRem = poolRemaining("free"), paidRem = poolRemaining("paid");
    // WHITELIST RESERVE is never public, in any phase.
    setStatus(els.reserveStatus, "Locked for the public", "locked");
    if (!hasContract) {
      setStatus(els.freeStatus, "Locked — not live yet", "locked");
      setStatus(els.paidStatus, "Locked — not live yet", "locked");
    } else if (state.phase === phaseValues.free) {
      if (freeRem === 0) setStatus(els.freeStatus, "Sold out", "locked");
      else setStatus(els.freeStatus, "Active", "active");
      setStatus(els.paidStatus, "Locked — opens after free sells out", "locked");
    } else if (state.phase === phaseValues.paid) {
      setStatus(els.freeStatus, freeRem === 0 ? "Sold out" : "Closed", "locked");
      if (paidRem === 0) setStatus(els.paidStatus, "Sold out", "locked");
      else setStatus(els.paidStatus, "Active", "active");
    } else if (state.phase === phaseValues.ended) {
      setStatus(els.freeStatus, freeRem === 0 ? "Sold out" : "Ended", "locked");
      setStatus(els.paidStatus, paidRem === 0 ? "Sold out" : "Ended", "locked");
    } else if (state.phase === phaseValues.closed) {
      setStatus(els.freeStatus, "Locked — mint closed", "locked");
      setStatus(els.paidStatus, "Locked — opens after free sells out", "locked");
    } else {
      setStatus(els.freeStatus, "Checking phase…", "");
      setStatus(els.paidStatus, "Checking phase…", "");
    }
  }
  function render() {
    els.phaseBadge.textContent = phaseName();
    els.phaseBadge.className = "phase-badge" +
      (state.phase === phaseValues.free ? " live-free" :
       state.phase === phaseValues.paid ? " live-paid" : "");
    renderPools();

    if (hasContract && state.minted !== null) {
      els.supplyText.textContent = state.minted.toLocaleString("en-US") + " / " +
        state.maxSupply.toLocaleString("en-US") + " minted";
      els.supplyFill.style.width = Math.min(100, (state.minted / state.maxSupply) * 100) + "%";
    } else {
      els.supplyText.textContent = "Supply " + (cfg.totalSupply || 1000).toLocaleString("en-US");
      els.supplyFill.style.width = "0%";
    }

    if (hasContract) {
      els.contractLine.hidden = false;
      els.contractLine.textContent = "Contract: " + cfg.contractAddress;
    } else {
      els.contractLine.hidden = true;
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
      els.walletLine.textContent = window.ethereum
        ? "Wallet not connected"
        : "No wallet detected — install a wallet such as MetaMask to mint.";
    } else if (state.chainId !== null && state.chainId !== cfg.chainId) {
      els.walletLine.textContent = "Connected " + shortAddr(state.account) +
        " — wrong network, switch to " + (cfg.chainName || "Robinhood Chain") + " (" + cfg.chainId + ").";
    } else {
      els.walletLine.textContent = "Connected " + shortAddr(state.account) +
        " on " + (cfg.chainName || "Robinhood Chain") + ".";
    }

    var ready = hasContract && !!state.account && state.chainId === cfg.chainId && !state.busy;
    if (!hasContract) {
      els.mintFree.textContent = "Mint opens Dec 24, 18:00 WIB";
      els.mintFree.disabled = true;
      els.mintPaid.textContent = "Mint Paid · $0.50";
      els.mintPaid.disabled = true;
    } else {
      els.mintFree.textContent = "Mint Free · 1 per wallet";
      els.mintFree.disabled = !(ready && state.phase === phaseValues.free && poolRemaining("free") !== 0);
      var priceLabel = "$0.50";
      if (state.paidPriceWei !== null) {
        priceLabel = formatEth(state.paidPriceWei * BigInt(state.qty)) + " ETH";
      }
      els.mintPaid.textContent = "Mint Paid ×" + state.qty + " · " + priceLabel;
      els.mintPaid.disabled = !(ready && state.phase === phaseValues.paid && state.paidPriceWei !== null && poolRemaining("paid") !== 0);
    }
    els.qtyValue.textContent = String(state.qty);
  }

  /* ---------------- wallet ---------------- */
  function ensureChain() {
    return window.ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: cfg.chainIdHex }]
    }).catch(function (err) {
      if (err && err.code === 4902) {
        var addParams = {
          chainId: cfg.chainIdHex,
          chainName: cfg.chainName || "Robinhood Chain",
          nativeCurrency: cfg.nativeCurrency || { name: "Ether", symbol: "ETH", decimals: 18 },
          rpcUrls: [cfg.rpcUrl]
        };
        if (cfg.explorerBaseUrl) addParams.blockExplorerUrls = [cfg.explorerBaseUrl];
        return window.ethereum.request({ method: "wallet_addEthereumChain", params: [addParams] });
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
      .then(function () {
        setTxStatus("Wallet connected on " + (cfg.chainName || "Robinhood Chain") + ".", "ok");
      })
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

  /* ---------------- quantity ---------------- */
  var maxQty = cfg.maxPaidPerWallet || 5;
  els.qtyMinus.addEventListener("click", function () {
    state.qty = Math.max(1, state.qty - 1); render();
  });
  els.qtyPlus.addEventListener("click", function () {
    state.qty = Math.min(maxQty, state.qty + 1); render();
  });

  /* ---------------- mint ---------------- */
  function waitReceipt(hash, triesLeft) {
    return rpc("eth_getTransactionReceipt", [hash]).then(function (receipt) {
      if (receipt) return receipt;
      if (triesLeft <= 0) return null;
      return new Promise(function (res) { setTimeout(res, 4000); })
        .then(function () { return waitReceipt(hash, triesLeft - 1); });
    }).catch(function () { return null; });
  }
  function sendMint(data, valueWei, label) {
    if (!window.ethereum || !state.account) {
      setTxStatus("Connect your wallet first.", "warn"); return;
    }
    state.busy = true; render();
    setTxStatus("Confirm the " + label + " transaction in your wallet…", "warn");
    window.ethereum.request({
      method: "eth_sendTransaction",
      params: [{
        from: state.account,
        to: cfg.contractAddress,
        data: data,
        value: "0x" + valueWei.toString(16)
      }]
    }).then(function (hash) {
      setTxStatus(label + " transaction submitted, waiting for confirmation…", "warn", hash);
      return waitReceipt(hash, 30).then(function (receipt) {
        if (receipt && receipt.status === "0x1") {
          setTxStatus(label + " confirmed. Your hero is minted.", "ok", hash);
        } else if (receipt) {
          setTxStatus(label + " transaction failed on-chain. No hero was minted.", "err", hash);
        } else {
          setTxStatus(label + " transaction submitted; confirmation is taking a while. Check the transaction before trying again.", "warn", hash);
        }
        return refreshContract();
      });
    }).catch(function (err) {
      var msg = err && err.message ? err.message : String(err);
      if (err && err.code === 4001) msg = "Transaction rejected in wallet.";
      setTxStatus(label + " failed: " + msg, "err");
    }).then(function () { state.busy = false; render(); });
  }
  els.mintFree.addEventListener("click", function () {
    sendMint((cfg.selectors || {}).mintFree, 0n, "Free mint");
  });
  els.mintPaid.addEventListener("click", function () {
    if (state.paidPriceWei === null) {
      setTxStatus("Paid mint price could not be read from the contract yet. Please wait and try again.", "err");
      return;
    }
    var data = (cfg.selectors || {}).mintPaid + encodeUint(state.qty);
    sendMint(data, state.paidPriceWei * BigInt(state.qty), "Paid mint");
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
        setPreregStatus("You are pre-registered for the game launch. Reminder: this does not guarantee a free mint or an allowlist spot.", "ok");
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
  refreshContract();
  loadPreregCount();
  if (hasContract) setInterval(refreshContract, 15000);
})();
