/* Module alimente : 2-pos-edge/index.html (navigation menus #/POS, #/POS/caisse et sous-vues POS) */
(function () {
  "use strict";

  var BRAND_TITLE = "Cheer Tec écosystèmes";
  var SESSION_KEY = "lexwallet_session_v3";
  var DEBOUNCE_MS = 40;
  var lastNavMs = 0;
  var lastNavTarget = "";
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
    "fiscalite & api": "/POS/fiscalite-api",
    "holding & kyc": "/POS/holding-kyc"
  });

  var ROUTE_VIEW_MAP = Object.freeze({
    "/pos/caisse": "view-caisse",
    "/pos/pnl-z": "view-pnl",
    "/pos/rapport-pnl-z": "view-pnl",
    "/pos/pnl": "view-pnl",
    "/pos/rapport": "view-pnl",
    "/pos/couts": "view-costs",
    "/pos/couts-tresorerie": "view-costs",
    "/pos/charges": "view-costs",
    "/pos/charges-fixes": "view-costs",
    "/pos/factures": "view-invoices",
    "/pos/factures-precompta": "view-invoices",
    "/pos/paie-charges": "view-hr",
    "/pos/rh-paie": "view-hr",
    "/pos/paie": "view-hr",
    "/pos/stocks-iot": "view-supply",
    "/pos/stocks-iot-scanners": "view-supply",
    "/pos/stocks": "view-supply",
    "/pos/iot": "view-supply",
    "/pos/fournisseurs": "view-suppliers",
    "/pos/fournisseurs-recettes": "view-suppliers",
    "/pos/tickets-qr": "view-history",
    "/pos/historique-qr": "view-history",
    "/pos/tickets": "view-history",
    "/pos/historique": "view-history",
    "/pos/fiscalite-api": "view-fiscal",
    "/pos/parametres-fiscaux": "view-fiscal",
    "/pos/fiscalite": "view-fiscal",
    "/pos/holding-kyc": "view-holding",
    "/pos/holding": "view-holding"
  });

  var ALL_MODULE_VIEWS = Object.freeze([
    "view-holding",
    "view-invoices",
    "view-hr",
    "view-caisse",
    "view-pnl",
    "view-costs",
    "view-history",
    "view-supply",
    "view-suppliers",
    "view-fiscal"
  ]);

  function safeParse(raw) {
    if (!raw || typeof raw !== "string") return null;
    try {
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function hasActiveSession() {
    if (typeof window === "undefined") return false;
    try {
      if (window.LexWalletAuthSession && typeof window.LexWalletAuthSession.isAuthenticated === "function") {
        if (window.LexWalletAuthSession.isAuthenticated() === true) return true;
      }
    } catch (_) {}
    try {
      if (window.__LEXWALLET_ACTIVE_SESSION__ && window.__LEXWALLET_ACTIVE_SESSION__.authenticated === true) {
        return true;
      }
    } catch (_) {}
    try {
      if (typeof window.sessionState !== "undefined" && window.sessionState && window.sessionState.authenticated === true) {
        return true;
      }
    } catch (_) {}
    try {
      if (window.localStorage && typeof window.localStorage.getItem === "function") {
        var stored = safeParse(window.localStorage.getItem(SESSION_KEY));
        if (stored && stored.authenticated === true) return true;
      }
    } catch (_) {}
    return false;
  }

  function normalizePath(raw) {
    var s = String(raw || "").trim();
    if (!s || s === "#" || s === "#/" || s === "/") return "/POS";
    if (s.indexOf("#") === 0) s = s.slice(1);
    if (s.indexOf("http://") === 0 || s.indexOf("https://") === 0) {
      var hashIdx = s.indexOf("#");
      s = hashIdx !== -1 ? s.slice(hashIdx + 1) : "/POS";
    }
    s = s.split("?")[0].trim();
    if (!s) return "/POS";
    if (s.charAt(0) !== "/") s = "/" + s;
    if (s.length > 1 && s.charAt(s.length - 1) === "/") s = s.slice(0, -1);
    if (s.toLowerCase() === "/pos") return "/POS";
    if (s.toLowerCase().indexOf("/pos/") === 0) {
      return "/POS" + s.slice(4).toLowerCase();
    }
    return s;
  }

  function setNodeVisibility(id, visible, displayValue) {
    if (typeof document === "undefined" || typeof document.getElementById !== "function") return;
    var el = document.getElementById(id);
    if (!el) return;
    if (visible) {
      if (el.classList && typeof el.classList.remove === "function") el.classList.remove("hidden");
      if (el.style) el.style.display = displayValue !== undefined ? displayValue : "block";
    } else {
      if (el.classList && typeof el.classList.add === "function") el.classList.add("hidden");
      if (el.style) el.style.display = "none";
    }
  }

  function applyBrandTitle(routePath) {
    var cleanRoute = hasActiveSession() ? normalizePath(routePath) : "/";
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
    if (!hasActiveSession() || syncingViews) return;
    syncingViews = true;
    try {
      var fns = [];
      if (lowerRoute.indexOf("/pos/holding") === 0) {
        fns = ["renderHoldingConsole"];
      } else if (lowerRoute.indexOf("/pos/pnl") === 0 || lowerRoute.indexOf("/pos/rapport") === 0) {
        fns = ["updatePnL", "updateHistory"];
      } else if (lowerRoute.indexOf("/pos/cout") === 0 || lowerRoute.indexOf("/pos/charge") === 0) {
        fns = ["updateCostsView", "updatePnL"];
      } else if (lowerRoute.indexOf("/pos/factur") === 0 || lowerRoute.indexOf("/pos/precompta") === 0) {
        fns = ["renderInvoicesView"];
      } else if (lowerRoute.indexOf("/pos/paie") === 0 || lowerRoute.indexOf("/pos/rh") === 0) {
        fns = ["renderHrPayrollAndBadges"];
      } else if (lowerRoute.indexOf("/pos/stock") === 0 || lowerRoute.indexOf("/pos/iot") === 0) {
        fns = ["updateStockView", "renderIoTSensors"];
      } else if (lowerRoute.indexOf("/pos/fournisseur") === 0 || lowerRoute.indexOf("/pos/recette") === 0) {
        fns = ["updateStockView", "updateRecipesView"];
      } else if (lowerRoute.indexOf("/pos/ticket") === 0 || lowerRoute.indexOf("/pos/historique") === 0) {
        fns = ["updateHistory"];
      } else if (lowerRoute.indexOf("/pos/fiscal") === 0 || lowerRoute.indexOf("/pos/parametre") === 0) {
        fns = ["renderFiscalSummary"];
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
    if (!hasActiveSession()) {
      var hiddenIds = [
        "view-caisse", "view-pos-hub", "view-holding", "view-invoices",
        "view-hr", "view-pnl", "view-costs", "view-history",
        "view-supply", "view-suppliers", "view-fiscal",
        "pos-subnav", "cc-v164-module-stage", "cc-v164-route-banner",
        "caisse-point-zero-root"
      ];
      for (var i = 0; i < hiddenIds.length; i += 1) {
        setNodeVisibility(hiddenIds[i], false, "none");
      }
      setNodeVisibility("view-home", true, "");
      return;
    }

    var cleanRoute = normalizePath(routePath);
    var lower = cleanRoute.toLowerCase();
    var isHub = lower === "/pos" || lower === "/pos/hub";
    var isCaisse = lower === "/pos/caisse" || lower.indexOf("/pos/caisse/") === 0;
    var targetViewId = isHub ? null : (ROUTE_VIEW_MAP[lower] || null);

    setNodeVisibility("view-home", false, "none");
    setNodeVisibility("pos-subnav", true, "");
    setNodeVisibility("view-pos-hub", isHub, "block");
    setNodeVisibility("pos-hub-panel", isHub, "block");
    setNodeVisibility("caisse-point-zero-root", isCaisse, "block");

    for (var j = 0; j < ALL_MODULE_VIEWS.length; j += 1) {
      var vid = ALL_MODULE_VIEWS[j];
      var showThis = !isHub && vid === targetViewId;
      setNodeVisibility(vid, showThis, "block");
    }

    var navCaisseBtn = document.getElementById("nav-btn-caisse");
    if (navCaisseBtn && navCaisseBtn.classList) {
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
    var clean = normalizePath(targetRoute);
    if (!hasActiveSession()) {
      try {
        if (window.location && window.location.hash !== "#/") {
          window.location.hash = "#/";
        }
      } catch (_) {}
      applyBrandTitle("/");
      syncActiveViewPanels("/");
      return;
    }

    var now = Date.now();
    if (clean === lastNavTarget && (now - lastNavMs) < DEBOUNCE_MS) return;
    lastNavMs = now;
    lastNavTarget = clean;

    var desiredHash = "#" + clean;

    try {
      if (window.location && window.location.hash !== desiredHash) {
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
      if (typeof window.dispatchEvent === "function" && typeof window.CustomEvent === "function") {
        window.dispatchEvent(new window.CustomEvent("cheer:nav:route-activated", {
          detail: { route: clean, title: BRAND_TITLE }
        }));
      }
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

  window.addEventListener("cheer:auth:session-changed", function (ev) {
    var detail = (ev && ev.detail) || {};
    var nextRoute = detail.authenticated === true ? "/POS" : "/";
    applyBrandTitle(nextRoute);
    syncActiveViewPanels(nextRoute);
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
