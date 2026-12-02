/* Module alimente : 2-pos-edge/index.html, 2-pos-edge/modules/auth-session.js, 2-pos-edge/modules/caisse.js, 2-pos-edge/modules/routes-visibility.js et 2-pos-edge/modules/nav-sync.js */
(function () {
  "use strict";

  var MAX_RENDER_CALLS = 60;
  var renderCounter = 0;

  var MODULES = {
    "caisse": { hash: "#/POS", title: "Caisse POS • CHEER-FLAGSHIP-01", isCaisse: true },
    "stocks": { hash: "#/POS/stocks", title: "Stocks & Ingrédients • CHEER-FLAGSHIP-01" },
    "pnl": { hash: "#/POS/pnl", title: "P&L & Tickets • CHEER-FLAGSHIP-01" },
    "factures": { hash: "#/POS/factures", title: "Factures & Pré-compta • CHEER-FLAGSHIP-01" },
    "rh": { hash: "#/POS/rh", title: "RH, Paie & Badges • CHEER-FLAGSHIP-01" },
    "holding": { hash: "#/POS/holding-kyc", title: "Holding & KYC • CBL TEC" },
    "hub": { hash: "#/POS", title: "Menu POS • CHEER-FLAGSHIP-01" }
  };

  function isSessionAuthenticated() {
      try {
        if (typeof window.sessionState !== "undefined" && window.sessionState && window.sessionState.authenticated === true) return true;
        if (window.__LEXWALLET_ACTIVE_SESSION__ && window.__LEXWALLET_ACTIVE_SESSION__.authenticated === true) return true;
        var raw = window.localStorage && window.localStorage.getItem("lexwallet_session_v3");
        if (!raw) return false;
        var parsed = JSON.parse(raw);
        return Boolean(parsed && parsed.authenticated === true);
      } catch (_) {
        return false;
      }
    }

    function hidePosScenesWhenLocked() {
    var ids = ["view-caisse", "view-pos-hub", "view-holding", "view-invoices", "view-hr", "view-pnl", "view-costs", "view-history", "pos-subnav", "cc-v164-module-stage", "cc-v164-route-banner", "caisse-point-zero-root"];
    for (var i = 0; i < ids.length; i += 1) {
      var el = document.getElementById(ids[i]);
      if (el) {
        el.classList.add("hidden");
        el.style.display = "none";
      }
    }
  }

  function getActiveKeyFromHash() {
    var h = String(window.location.hash || "#/POS").toLowerCase();
    if (h.indexOf("stocks") !== -1 || h.indexOf("ingredient") !== -1) return "stocks";
    if (h.indexOf("pnl") !== -1 || h.indexOf("ticket") !== -1) return "pnl";
    if (h.indexOf("facture") !== -1 || h.indexOf("invoice") !== -1 || h.indexOf("compta") !== -1) return "factures";
    if (h.indexOf("/rh") !== -1 || h.indexOf("badge") !== -1 || h.indexOf("paie") !== -1) return "rh";
    if (h.indexOf("holding") !== -1 || h.indexOf("kyc") !== -1) return "holding";
    if (h === "#/pos" || h === "#/pos/") return "hub";
    return "hub";
  }

  function ensureStage() {
    var stage = document.getElementById("cc-v164-module-stage");
    if (!stage) {
      stage = document.createElement("section");
      stage.id = "cc-v164-module-stage";
      stage.setAttribute("data-cheer-v164-stage", "1");
      stage.style.cssText = "margin:12px auto;max-width:1280px;padding:0 12px;";
      var anchor = document.querySelector("main") || document.body;
      anchor.appendChild(stage);
    }
    return stage;
  }

  function showPosHubMenus() {
      var hub = document.getElementById("view-pos-hub");
      var subnav = document.getElementById("pos-subnav");
      var home = document.getElementById("view-home");
      if (home) { home.classList.add("hidden"); home.style.display = "none"; }
      if (hub) { hub.classList.remove("hidden"); hub.style.display = "block"; }
      if (subnav) { subnav.classList.remove("hidden"); subnav.style.display = "flex"; }
    }

    
    function activatePosModuleRoute(rawRoute) {
      try {
        if (!isSessionAuthenticated()) {
          hidePosScenesWhenLocked();
          return;
        }
        var r = String(rawRoute || window.location.hash || "#/POS").toLowerCase();
        var idx = r.indexOf("#");
        if (idx !== -1) r = r.slice(idx + 1);
        if (!r || r === "/") r = "/pos";
        if (!r.startsWith("/")) r = "/" + r;

        var viewMap = {
          "/pos": "view-pos-hub",
          "/pos/caisse": "view-caisse",
          "/pos/rapport-pnl-z": "view-pnl",
          "/pos/pnl": "view-pnl",
          "/pos/couts-tresorerie": "view-costs",
          "/pos/couts": "view-costs",
          "/pos/factures-precompta": "view-invoices",
          "/pos/factures": "view-invoices",
          "/pos/rh-paie": "view-hr",
          "/pos/rh": "view-hr",
          "/pos/stocks-iot-scanners": "view-supply",
          "/pos/stocks": "view-supply",
          "/pos/fournisseurs-recettes": "view-suppliers",
          "/pos/fournisseurs": "view-suppliers",
          "/pos/historique-qr": "view-history",
          "/pos/historique": "view-history",
          "/pos/parametres-fiscaux": "view-fiscal",
          "/pos/fiscalite": "view-fiscal",
          "/pos/holding-kyc": "view-holding",
          "/pos/holding": "view-holding"
        };

        var activeViewId = viewMap[r] || "view-pos-hub";
        var allViews = [
          "view-home",
          "view-pos-hub",
          "view-caisse",
          "view-holding",
          "view-invoices",
          "view-hr",
          "view-pnl",
          "view-costs",
          "view-history",
          "view-supply",
          "view-suppliers",
          "view-fiscal"
        ];

        for (var i = 0; i < allViews.length; i += 1) {
          var id = allViews[i];
          var el = document.getElementById(id);
          if (!el) continue;
          if (id === activeViewId) {
            el.classList.remove("hidden");
            el.style.display = id === "view-pos-hub" ? "block" : "";
          } else {
            el.classList.add("hidden");
            el.style.display = "none";
          }
        }

        var subnav = document.getElementById("pos-subnav");
        if (subnav) {
          if (activeViewId === "view-pos-hub" || activeViewId === "view-caisse") {
            subnav.classList.add("hidden");
            subnav.style.display = "none";
          } else {
            subnav.classList.remove("hidden");
            subnav.style.display = "flex";
          }
        }

        var caisseRoot = document.getElementById("caisse-point-zero-root");
        if (caisseRoot) {
          if (activeViewId === "view-caisse") {
            caisseRoot.classList.remove("hidden");
            caisseRoot.style.display = "block";
          } else {
            caisseRoot.classList.add("hidden");
            caisseRoot.style.display = "none";
          }
        }

        if (activeViewId === "view-caisse") {
          var vc = document.getElementById("view-caisse");
          if (vc && !document.getElementById("cc-v164-caisse-back-hub")) {
            var bar = document.createElement("div");
            bar.id = "cc-v164-caisse-back-hub";
            bar.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 14px;border-radius:12px;background:#0f172a;border:1px solid #1e293b;font-family:monospace;font-size:12px;";
            bar.innerHTML = "<span style=\"color:#34d399;font-weight:700;\">CAISSE PLEIN ÉCRAN • #/POS/caisse</span><button type=\"button\" id=\"cc-v164-caisse-back-btn\" style=\"padding:6px 12px;border-radius:8px;border:none;background:#0284c7;color:#fff;font-weight:700;cursor:pointer;\">← Retour Menu #/POS</button>";
            vc.insertBefore(bar, vc.firstChild);
            var backBtn = document.getElementById("cc-v164-caisse-back-btn");
            if (backBtn) {
              backBtn.addEventListener("click", function () {
                if (typeof window.navigateRoute === "function") window.navigateRoute("/POS");
                else { window.location.hash = "#/POS"; activatePosModuleRoute("/POS"); }
              });
            }
          }
        }

        if (activeViewId === "view-pnl" && typeof window.updatePnL === "function") window.updatePnL();
        else if (activeViewId === "view-costs" && typeof window.updateCostsView === "function") window.updateCostsView();
        else if (activeViewId === "view-invoices" && typeof window.renderInvoicesView === "function") window.renderInvoicesView();
        else if (activeViewId === "view-hr" && typeof window.renderHrPayrollAndBadges === "function") window.renderHrPayrollAndBadges();
        else if (activeViewId === "view-history" && typeof window.updateHistory === "function") window.updateHistory();
        else if (activeViewId === "view-supply" && typeof window.updateStockView === "function") window.updateStockView();
        else if (activeViewId === "view-holding" && typeof window.renderHoldingConsole === "function") window.renderHoldingConsole();
      } catch (_) {}
    }

    function renderActiveModule(forceKey) {
    renderCounter += 1;
    if (renderCounter > MAX_RENDER_CALLS) {
      return;
    }

    if (!isSessionAuthenticated()) {
      hidePosScenesWhenLocked();
      return;
    }

    activatePosModuleRoute(window.location.hash);
      var key = forceKey || getActiveKeyFromHash();
      if (key === "hub") { showPosHubMenus(); }
    var meta = MODULES[key] || MODULES["hub"];
    var stage = ensureStage();
    stage.classList.remove("hidden");
    stage.style.display = "";

    var existingBanner = document.getElementById("cc-v164-route-banner");
    if (!existingBanner) {
      existingBanner = document.createElement("div");
      existingBanner.id = "cc-v164-route-banner";
      existingBanner.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px;margin-bottom:10px;border-radius:10px;background:#0f172a;border:1px solid #1e293b;color:#e2e8f0;font-family:monospace;font-size:12px;";
      stage.appendChild(existingBanner);
    }
    existingBanner.classList.remove("hidden");
    existingBanner.style.display = "flex";
    existingBanner.innerHTML =
      '<span>Route active : <strong>' + meta.hash + '</strong> • ' + meta.title + '</span>' +
      '<button type="button" id="cc-v164-back-caisse" style="padding:5px 10px;border-radius:7px;border:none;background:#16a34a;color:#fff;font-weight:700;font-size:12px;cursor:pointer;">Retour Caisse</button>';

    var backBtn = document.getElementById("cc-v164-back-caisse");
    if (backBtn && !backBtn.dataset.bound) {
      backBtn.dataset.bound = "1";
      backBtn.addEventListener("click", function () {
        window.location.hash = "#/POS";
            activatePosModuleRoute("/POS");
      });
    }

    if (typeof window.cheerRenderModuleContent === "function") {
      try { window.cheerRenderModuleContent(key, stage); } catch (_) {}
    }
  }

  document.addEventListener("click", function (ev) {
    var target = ev.target && ev.target.closest ? ev.target.closest("a, button, [data-route], [onclick]") : null;
    if (!target) return;
    var txt = (target.getAttribute("data-route") || target.getAttribute("onclick") || target.getAttribute("href") || target.textContent || "").toLowerCase();
    if (txt.indexOf("stock") !== -1) setTimeout(function () { renderActiveModule("stocks"); }, 30);
    else if (txt.indexOf("pnl") !== -1 || txt.indexOf("ticket") !== -1) setTimeout(function () { renderActiveModule("pnl"); }, 30);
    else if (txt.indexOf("facture") !== -1 || txt.indexOf("compta") !== -1) setTimeout(function () { renderActiveModule("factures"); }, 30);
    else if (txt.indexOf("rh") !== -1 || txt.indexOf("badge") !== -1 || txt.indexOf("paie") !== -1) setTimeout(function () { renderActiveModule("rh"); }, 30);
    else if (txt.indexOf("holding") !== -1 || txt.indexOf("kyc") !== -1) setTimeout(function () { renderActiveModule("holding"); }, 30);
    else if (txt.indexOf("caisse") !== -1) setTimeout(function () { renderActiveModule("caisse"); }, 30);
  }, true);

  window.addEventListener("hashchange", function () {
    setTimeout(function () { renderActiveModule(); }, 25);
  });

  document.addEventListener("DOMContentLoaded", function () {
    renderActiveModule();
  });

  setTimeout(function () {
    renderActiveModule();
  }, 150);
})();
