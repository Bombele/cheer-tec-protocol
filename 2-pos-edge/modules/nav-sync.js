/* Module alimente : 2-pos-edge/index.html (navigation menus #/POS, #/POS/caisse et sous-vues POS) */
(function () {
  "use strict";

  var BRAND_TITLE = "Cheer Tec écosystèmes";
  var DEBOUNCE_MS = 90;
  var lastNavMs = 0;
  var syncingViews = false;

  var MENU_ROUTES = Object.freeze({
    "pos": "/POS",
    "menu pos": "/POS",
    "← /pos": "/POS",
    "caisse": "/POS/caisse",
    "/pos/caisse": "/POS/caisse",
    "p&l / z": "/POS/pnl-z",
    "coûts": "/POS/couts",
    "couts": "/POS/couts",
    "factures": "/POS/factures",
    "paie & charges": "/POS/paie-charges",
    "stocks / iot": "/POS/stocks-iot",
    "fournisseurs": "/POS/fournisseurs",
    "tickets & qr": "/POS/tickets-qr",
    "fiscalité & api": "/POS/fiscalite-api",
    "holding & kyc": "/POS/holding-kyc"
  });

  function normalizePath(raw) {
    var s = String(raw || "").trim();
    if (!s || s === "#" || s === "#/" || s === "/") return "/POS";
    if (s.indexOf("#") === 0) s = s.slice(1);
    if (s.indexOf("http://") === 0 || s.indexOf("https://") === 0) {
      var hashIdx = s.indexOf("#");
      s = hashIdx !== -1 ? s.slice(hashIdx + 1) : "/POS";
    }
    if (!s) return "/POS";
    return s.charAt(0) === "/" ? s : "/" + s;
  }

  function applyBrandTitle(routePath) {
    var cleanRoute = normalizePath(routePath);
    if (document.title !== BRAND_TITLE) {
      document.title = BRAND_TITLE;
    }

    var h1s = document.querySelectorAll("h1");
    for (var i = 0; i < h1s.length; i += 1) {
      var t = String(h1s[i].textContent || "").trim();
      if (t === "lexwallet.app" || t === "Cheer Tec • LexWallet POS (Point Zéro)") {
        h1s[i].textContent = BRAND_TITLE;
      }
    }

    var routeDisp = document.getElementById("route-url-display");
    if (routeDisp) {
      routeDisp.textContent = BRAND_TITLE + " • #" + cleanRoute;
    }
  }

  function refreshLinkedModules(lowerRoute) {
    if (syncingViews) return;
    syncingViews = true;
    try {
      var fns = [];
      if (lowerRoute.indexOf("/pos/pnl") === 0 || lowerRoute.indexOf("/pos/rapport") === 0) {
        fns = ["updatePnL", "updateHistory"];
      } else if (lowerRoute.indexOf("/pos/stock") === 0 || lowerRoute.indexOf("/pos/iot") === 0 || lowerRoute.indexOf("/pos/fournisseur") === 0) {
        fns = ["updateStockView"];
      } else if (lowerRoute.indexOf("/pos/ticket") === 0 || lowerRoute.indexOf("/pos/historique") === 0) {
        fns = ["updateHistory"];
      } else if (lowerRoute.indexOf("/pos/cout") === 0 || lowerRoute.indexOf("/pos/charge") === 0) {
        fns = ["updateCostsView", "updatePnL"];
      } else {
        fns = ["updatePnL", "updateStockView", "updateHistory"];
      }

      for (var i = 0; i < fns.length; i += 1) {
        var fn = window[fns[i]];
        if (typeof fn === "function") {
          try { fn(); } catch (_) {}
        }
      }
    } finally {
      syncingViews = false;
    }
  }

  function syncActiveViewPanels(routePath) {
    try {
      var __s = window.__LEXWALLET_ACTIVE_SESSION__ ||
        JSON.parse((window.localStorage && window.localStorage.getItem("lexwallet_session_v3")) || "null");
      if (!__s || __s.authenticated !== true) {
        var __ids = [
          "view-caisse", "view-pos-hub", "view-holding", "view-invoices",
          "view-hr", "view-pnl", "view-costs", "view-history",
          "pos-subnav", "cc-v164-module-stage", "cc-v164-route-banner",
          "caisse-point-zero-root"
        ];
        for (var __i = 0; __i < __ids.length; __i += 1) {
          var __e = document.getElementById(__ids[__i]);
          if (__e) {
            __e.classList.add("hidden");
            __e.style.display = "none";
          }
        }
        return;
      }
    } catch (_) {
      return;
    }

    var cleanRoute = normalizePath(routePath);
    var lower = cleanRoute.toLowerCase();
    var isCaisse = lower === "/pos/caisse" || lower.indexOf("/pos/caisse/") === 0;

    var viewCaisse = document.getElementById("view-caisse");
    if (viewCaisse) {
      viewCaisse.classList.toggle("hidden", !isCaisse);
      viewCaisse.style.display = isCaisse ? "block" : "none";
    }

    var caisseRoot = document.getElementById("caisse-point-zero-root");
    if (caisseRoot) {
      caisseRoot.classList.toggle("hidden", !isCaisse);
      caisseRoot.style.display = isCaisse ? "block" : "none";
    }

    var hubPanel = document.getElementById("pos-hub-panel");
    if (hubPanel) {
      hubPanel.classList.toggle("hidden", isCaisse);
    }

    var navCaisseBtn = document.getElementById("nav-btn-caisse");
    if (navCaisseBtn) {
      navCaisseBtn.classList.remove("hidden");
    }

    if (typeof window.renderRoute === "function") {
      try { window.renderRoute(cleanRoute); } catch (_) {}
    }

    if (
      isCaisse &&
      window.LexWalletModules &&
      window.LexWalletModules.caisse &&
      typeof window.LexWalletModules.caisse.openCaisse === "function"
    ) {
      try { window.LexWalletModules.caisse.openCaisse(); } catch (_) {}
    }

    refreshLinkedModules(lower);
  }

  function navigateToMenu(targetRoute) {
    var now = Date.now();
    if (now - lastNavMs < DEBOUNCE_MS) return;
    lastNavMs = now;

    var clean = normalizePath(targetRoute);
    var desiredHash = "#" + clean;

    try {
      if (window.location.hash !== desiredHash) {
        window.location.hash = desiredHash;
      }
    } catch (_) {}

    try {
      if (typeof window.navigateRoute === "function") {
        window.navigateRoute(clean);
      }
    } catch (_) {}

    applyBrandTitle(clean);
    syncActiveViewPanels(clean);

    try {
      window.dispatchEvent(new CustomEvent("cheer:nav:route-activated", {
        detail: { route: clean, title: BRAND_TITLE }
      }));
    } catch (_) {}
  }

  function resolveTargetFromElement(el) {
    if (!el) return null;
    var attrRoute = el.getAttribute("data-nav-route") || el.getAttribute("data-route") || "";
    if (attrRoute) return attrRoute;

    var href = String(el.getAttribute("href") || "").trim();
    if (href && href.indexOf("#/") === 0) return href.slice(1);

    var onclickAttr = String(el.getAttribute("onclick") || "");
    var match = onclickAttr.match(/navigateRoute\(\s*['"]([^'"]+)['"]\s*\)/i);
    if (match && match[1]) return match[1];

    var label = String(el.textContent || "").trim().toLowerCase();
    if (MENU_ROUTES[label]) return MENU_ROUTES[label];

    return null;
  }

  document.addEventListener("click", function (ev) {
    var el = ev.target && ev.target.closest
      ? ev.target.closest("a, button, [role='tab'], [data-nav-route], [data-route]")
      : null;
    if (!el) return;
    if (el.closest && el.closest("#caisse-point-zero-root")) return;

    var route = resolveTargetFromElement(el);
    if (!route) return;

    if (el.tagName === "A") {
      ev.preventDefault();
    }
    navigateToMenu(route);
  }, true);

  window.addEventListener("hashchange", function () {
    var current = normalizePath(window.location.hash || "/POS");
    applyBrandTitle(current);
    syncActiveViewPanels(current);
  }, { passive: true });

  window.addEventListener("cheer:sale_validated", function () {
    var current = normalizePath(window.location.hash || "/POS");
    refreshLinkedModules(current.toLowerCase());
  }, { passive: true });

  window.LexWalletModules = window.LexWalletModules || {};
  window.LexWalletModules.navSync = {
    sync: function () {
      var current = normalizePath(window.location.hash || "/POS");
      applyBrandTitle(current);
      syncActiveViewPanels(current);
    },
    go: navigateToMenu
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      window.LexWalletModules.navSync.sync();
    }, { once: true });
  } else {
    window.LexWalletModules.navSync.sync();
  }
})();
