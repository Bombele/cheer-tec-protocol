/* Module alimente : 2-pos-edge/index.html (onLexWalletSessionChange, syncActiveView, sessionState), nav-sync.js et routes-visibility.js */
(function () {
  "use strict";

  var DEFAULT_EMAIL = "cbltec@proton.me";
  var DEFAULT_TENANT = "CHEER-FLAGSHIP-01";
  var routingBusy = false;

  var CANONICAL_ROUTES = Object.freeze([
    "/",
    "/POS",
    "/POS/caisse",
    "/POS/pnl-z",
    "/POS/couts",
    "/POS/factures",
    "/POS/paie-charges",
    "/POS/stocks-iot",
    "/POS/fournisseurs",
    "/POS/tickets-qr",
    "/POS/fiscalite-api",
    "/POS/holding-kyc"
  ]);

  var ROUTE_ALIASES = Object.freeze({
    "": "/",
    "/": "/",
    "/home": "/",
    "/login": "/",
    "/pos": "/POS",
    "/pos/hub": "/POS",
    "/pos/caisse": "/POS/caisse",
    "/pos/caisse/encaissement": "/POS/caisse",
    "/pos/pnl": "/POS/pnl-z",
    "/pos/pnl-z": "/POS/pnl-z",
    "/pos/rapport-pnl-z": "/POS/pnl-z",
    "/pos/couts": "/POS/couts",
    "/pos/couts-tresorerie": "/POS/couts",
    "/pos/tresorerie": "/POS/couts",
    "/pos/charges": "/POS/couts",
    "/pos/factures": "/POS/factures",
    "/pos/factures-precompta": "/POS/factures",
    "/pos/precompta": "/POS/factures",
    "/pos/rh": "/POS/paie-charges",
    "/pos/paie": "/POS/paie-charges",
    "/pos/paie-charges": "/POS/paie-charges",
    "/pos/stocks": "/POS/stocks-iot",
    "/pos/iot": "/POS/stocks-iot",
    "/pos/stocks-iot": "/POS/stocks-iot",
    "/pos/stocks-iot-scanners": "/POS/stocks-iot",
    "/pos/fournisseurs": "/POS/fournisseurs",
    "/pos/fournisseurs-recettes": "/POS/fournisseurs",
    "/pos/recettes": "/POS/fournisseurs",
    "/pos/tickets": "/POS/tickets-qr",
    "/pos/tickets-qr": "/POS/tickets-qr",
    "/pos/historique": "/POS/tickets-qr",
    "/pos/historique-qr": "/POS/tickets-qr",
    "/pos/fiscalite": "/POS/fiscalite-api",
    "/pos/fiscalite-api": "/POS/fiscalite-api",
    "/pos/parametres-fiscaux": "/POS/fiscalite-api",
    "/pos/holding": "/POS/holding-kyc",
    "/pos/holding-kyc": "/POS/holding-kyc"
  });

  var ROUTE_VIEW_IDS = Object.freeze({
    "/POS/caisse": "view-caisse",
    "/POS/pnl-z": "view-pnl",
    "/POS/couts": "view-costs",
    "/POS/factures": "view-invoices",
    "/POS/paie-charges": "view-hr",
    "/POS/stocks-iot": "view-supply",
    "/POS/fournisseurs": "view-suppliers",
    "/POS/tickets-qr": "view-history",
    "/POS/fiscalite-api": "view-fiscal",
    "/POS/holding-kyc": "view-holding"
  });

  var ALL_MODULE_VIEW_IDS = Object.freeze([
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

  function normalizeRoute(input) {
    var raw = String(input || "/").trim();
    if (raw.charAt(0) === "#") {
      raw = raw.slice(1);
    }
    raw = raw.split("?")[0].split("#")[0].trim();
    if (!raw) return "/";
    if (raw.charAt(0) !== "/") {
      raw = "/" + raw;
    }
    raw = raw.replace(/\/{2,}/g, "/");
    if (raw.length > 1 && raw.charAt(raw.length - 1) === "/") {
      raw = raw.slice(0, -1);
    }
    var lower = raw.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(ROUTE_ALIASES, lower)) {
      return ROUTE_ALIASES[lower];
    }
    return raw;
  }

  function hasActiveSession() {
    try {
      if (typeof window !== "undefined" && window.LexWalletAuthSession && typeof window.LexWalletAuthSession.isAuthenticated === "function") {
        return window.LexWalletAuthSession.isAuthenticated() === true;
      }
    } catch (_) {}

    try {
      if (typeof window !== "undefined" && window.sessionState && window.sessionState.authenticated === true) {
        return true;
      }
    } catch (_) {}

    try {
      if (typeof window !== "undefined" && window.__LEXWALLET_ACTIVE_SESSION__ && window.__LEXWALLET_ACTIVE_SESSION__.authenticated === true) {
        return true;
      }
    } catch (_) {}

    try {
      if (typeof window !== "undefined" && window.localStorage && typeof window.localStorage.getItem === "function") {
        var raw = window.localStorage.getItem("lexwallet_session_v3");
        if (raw) {
          var parsed = JSON.parse(raw);
          if (parsed && parsed.authenticated === true) return true;
        }
      }
    } catch (_) {}

    return false;
  }

  function isHoldingSession() {
    if (!hasActiveSession()) return false;
    try {
      if (typeof window !== "undefined" && window.LexWalletAuthSession && typeof window.LexWalletAuthSession.isHoldingAdmin === "function") {
        if (window.LexWalletAuthSession.isHoldingAdmin() === true) return true;
      }
    } catch (_) {}

    try {
      if (typeof window !== "undefined" && window.sessionState) {
        var r = String(window.sessionState.role || "").trim().toLowerCase();
        var e = String(window.sessionState.email || "").trim().toLowerCase();
        if (r === "holding" || r === "admin_holding" || e === DEFAULT_EMAIL) return true;
      }
    } catch (_) {}

    try {
      if (typeof window !== "undefined" && window.__LEXWALLET_ACTIVE_SESSION__) {
        var ar = String(window.__LEXWALLET_ACTIVE_SESSION__.role || "").trim().toLowerCase();
        var ae = String(window.__LEXWALLET_ACTIVE_SESSION__.email || "").trim().toLowerCase();
        if (ar === "holding" || ar === "admin_holding" || ae === DEFAULT_EMAIL) return true;
      }
    } catch (_) {}

    return false;
  }

  function setElVisible(el, visible, displayValue) {
    if (!el) return;
    if (visible) {
      if (el.classList && typeof el.classList.remove === "function") {
        el.classList.remove("hidden");
      }
      if (el.style) {
        el.style.display = displayValue || "block";
      }
    } else {
      if (el.classList && typeof el.classList.add === "function") {
        el.classList.add("hidden");
      }
      if (el.style) {
        el.style.display = "none";
      }
    }
  }

  function applyRouteVisibility(route) {
    if (typeof document === "undefined" || typeof document.getElementById !== "function") return;
    var authed = hasActiveSession();
    var holding = isHoldingSession();
    var clean = !authed ? "/" : (route === "/POS/holding-kyc" && !holding ? "/POS" : normalizeRoute(route));

    var homeEl = document.getElementById("view-home");
    var hubEl = document.getElementById("view-pos-hub");
    var subnavEl = document.getElementById("pos-subnav");
    var caisseRootEl = document.getElementById("caisse-point-zero-root");

    if (!authed) {
      setElVisible(homeEl, true, "flex");
      setElVisible(hubEl, false, "none");
      setElVisible(subnavEl, false, "none");
      setElVisible(caisseRootEl, false, "none");
      for (var i = 0; i < ALL_MODULE_VIEW_IDS.length; i += 1) {
        setElVisible(document.getElementById(ALL_MODULE_VIEW_IDS[i]), false, "none");
      }
      return;
    }

    setElVisible(homeEl, false, "none");
    setElVisible(subnavEl, true, "flex");

    if (clean === "/" || clean === "/POS") {
      setElVisible(hubEl, true, "block");
      setElVisible(caisseRootEl, false, "none");
      for (var j = 0; j < ALL_MODULE_VIEW_IDS.length; j += 1) {
        setElVisible(document.getElementById(ALL_MODULE_VIEW_IDS[j]), false, "none");
      }
      return;
    }

    setElVisible(hubEl, false, "none");
    var activeViewId = ROUTE_VIEW_IDS[clean] || null;
    for (var k = 0; k < ALL_MODULE_VIEW_IDS.length; k += 1) {
      var viewId = ALL_MODULE_VIEW_IDS[k];
      setElVisible(document.getElementById(viewId), viewId === activeViewId, "block");
    }
    setElVisible(caisseRootEl, activeViewId === "view-caisse", "block");
  }

  function navigateRoute(targetRoute) {
    if (routingBusy) return;
    routingBusy = true;
    try {
      var authed = hasActiveSession();
      var holding = isHoldingSession();
      var clean = normalizeRoute(targetRoute);
      if (!authed) {
        clean = "/";
      } else if (clean === "/POS/holding-kyc" && !holding) {
        clean = "/POS";
      }

      if (typeof window !== "undefined" && window.location) {
        var desiredHash = "#" + clean;
        if (window.location.hash !== desiredHash) {
          window.location.hash = desiredHash;
        }
      }

      if (typeof document !== "undefined" && typeof document.getElementById === "function") {
        var urlDisp = document.getElementById("route-url-display");
        if (urlDisp) {
          urlDisp.textContent = "Cheer Tec écosystèmes • https://lexwallet.app/#" + clean;
        }
      }

      applyRouteVisibility(clean);

      if (typeof window !== "undefined") {
        if (typeof window.updateHeader === "function") {
          try { window.updateHeader(); } catch (_) {}
        }
        if (clean === "/POS/caisse" && typeof window.renderCaisse === "function") {
          try { window.renderCaisse(); } catch (_) {}
        } else if (clean === "/POS/pnl-z" && typeof window.updatePnlView === "function") {
          try { window.updatePnlView(); } catch (_) {}
        } else if (clean === "/POS/couts" && typeof window.updateCostsView === "function") {
          try { window.updateCostsView(); } catch (_) {}
        } else if (clean === "/POS/factures" && typeof window.renderInvoices === "function") {
          try { window.renderInvoices(); } catch (_) {}
        } else if (clean === "/POS/paie-charges" && typeof window.renderHrView === "function") {
          try { window.renderHrView(); } catch (_) {}
        } else if (clean === "/POS/stocks-iot" && typeof window.renderSupplyView === "function") {
          try { window.renderSupplyView(); } catch (_) {}
        } else if (clean === "/POS/fournisseurs" && typeof window.renderSuppliersView === "function") {
          try { window.renderSuppliersView(); } catch (_) {}
        } else if (clean === "/POS/tickets-qr" && typeof window.updateHistory === "function") {
          try { window.updateHistory(); } catch (_) {}
        } else if (clean === "/POS/fiscalite-api" && typeof window.renderFiscalSummary === "function") {
          try { window.renderFiscalSummary(); } catch (_) {}
        } else if (clean === "/POS/holding-kyc" && holding && typeof window.renderHoldingConsole === "function") {
          try { window.renderHoldingConsole(); } catch (_) {}
        }
      }
    } finally {
      routingBusy = false;
    }
  }

  function getCurrentRoute() {
    if (typeof window !== "undefined" && window.location && typeof window.location.hash === "string") {
      return normalizeRoute(window.location.hash);
    }
    return "/";
  }

  if (typeof window !== "undefined") {
    window.LexWalletRouter = Object.freeze({
      DEFAULT_TENANT: DEFAULT_TENANT,
      CANONICAL_ROUTES: CANONICAL_ROUTES,
      ROUTE_ALIASES: ROUTE_ALIASES,
      normalizeRoute: normalizeRoute,
      navigateRoute: navigateRoute,
      getCurrentRoute: getCurrentRoute,
      hasActiveSession: hasActiveSession,
      isHoldingSession: isHoldingSession,
      applyRouteVisibility: applyRouteVisibility
    });
    window.LexWalletModules = window.LexWalletModules || {};
    window.LexWalletModules.router = window.LexWalletRouter;
    window.navigateRoute = navigateRoute;
  }
})();
