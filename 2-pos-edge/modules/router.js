/* Module alimente : 2-pos-edge/index.html, auth-session.js, nav-sync.js, routes-visibility.js, caisse.js, pnl-tickets.js et stocks-ingredients.js */
(function () {
  "use strict";

  var SESSION_KEY = "lexwallet_session_v3";
  var routingBusy = false;
  var lastRoute = "/";

  var ROUTE_ALIASES = Object.freeze({
    "": "/",
    "/": "/",
    "/pos": "/POS",
    "/pos/hub": "/POS",
    "/pos/caisse": "/POS/caisse",
    "/pos/register": "/POS/caisse",
    "/pos/pnl": "/POS/pnl-z",
    "/pos/pnl-z": "/POS/pnl-z",
    "/pos/rapport": "/POS/pnl-z",
    "/pos/rapport-pnl-z": "/POS/pnl-z",
    "/pos/couts": "/POS/couts",
    "/pos/couts-tresorerie": "/POS/couts",
    "/pos/charges": "/POS/couts",
    "/pos/charges-fixes": "/POS/couts",
    "/pos/factures": "/POS/factures",
    "/pos/factures-precompta": "/POS/factures",
    "/pos/paie": "/POS/paie-charges",
    "/pos/paie-charges": "/POS/paie-charges",
    "/pos/rh-paie": "/POS/paie-charges",
    "/pos/stocks": "/POS/stocks-iot",
    "/pos/iot": "/POS/stocks-iot",
    "/pos/stocks-iot": "/POS/stocks-iot",
    "/pos/stocks-iot-scanners": "/POS/stocks-iot",
    "/pos/fournisseurs": "/POS/fournisseurs",
    "/pos/fournisseurs-recettes": "/POS/fournisseurs",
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

  function safeParse(raw) {
    if (!raw || typeof raw !== "string") return null;
    try {
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function isAuthenticatedSession() {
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

  function normalizeRoute(rawPath) {
    var s = String(rawPath || "").trim();
    if (!s || s === "#" || s === "#/" || s === "/") return "/";
    if (s.indexOf("#") === 0) s = s.slice(1);
    if (s.indexOf("http://") === 0 || s.indexOf("https://") === 0) {
      var hashIdx = s.indexOf("#");
      s = hashIdx !== -1 ? s.slice(hashIdx + 1) : "/";
    }
    s = s.split("?")[0].trim().toLowerCase();
    if (!s || s === "/") return "/";
    if (s.charAt(0) !== "/") s = "/" + s;
    if (s.length > 1 && s.charAt(s.length - 1) === "/") s = s.slice(0, -1);
    if (ROUTE_ALIASES[s]) return ROUTE_ALIASES[s];
    if (s.indexOf("/pos/") !== 0 && s !== "/pos") {
      var prefixed = "/pos" + s;
      if (ROUTE_ALIASES[prefixed]) return ROUTE_ALIASES[prefixed];
    }
    return s;
  }

  function setElHidden(id, hidden, visibleDisplay) {
    if (typeof document === "undefined" || typeof document.getElementById !== "function") return;
    var el = document.getElementById(id);
    if (!el) return;
    if (hidden) {
      if (el.classList && typeof el.classList.add === "function") el.classList.add("hidden");
      if (el.style) el.style.display = "none";
    } else {
      if (el.classList && typeof el.classList.remove === "function") el.classList.remove("hidden");
      if (el.style) el.style.display = visibleDisplay !== undefined ? visibleDisplay : "";
    }
  }

  function enforceUnauthenticatedHome() {
    lastRoute = "/";
    try {
      if (window.location && window.location.hash !== "#/") {
        window.location.hash = "#/";
      }
    } catch (_) {}
    var hiddenIds = [
      "view-caisse", "view-pos-hub", "view-holding", "view-invoices",
      "view-hr", "view-pnl", "view-costs", "view-history",
      "view-supply", "view-suppliers", "view-fiscal",
      "pos-subnav", "cc-v164-module-stage", "cc-v164-route-banner",
      "caisse-point-zero-root"
    ];
    for (var i = 0; i < hiddenIds.length; i += 1) {
      setElHidden(hiddenIds[i], true, "none");
    }
    setElHidden("view-home", false, "");
  }

  function applyAuthenticatedContainers(cleanRoute) {
    setElHidden("view-home", true, "none");
    setElHidden("pos-subnav", false, "");

    var isHub = cleanRoute === "/POS";
    var isCaisse = cleanRoute === "/POS/caisse";
    var targetViewId = ROUTE_VIEW_IDS[cleanRoute] || null;

    setElHidden("view-pos-hub", !isHub, isHub ? "block" : "none");
    setElHidden("caisse-point-zero-root", !isCaisse, isCaisse ? "block" : "none");

    for (var i = 0; i < ALL_MODULE_VIEW_IDS.length; i += 1) {
      var vid = ALL_MODULE_VIEW_IDS[i];
      var shouldShow = !isHub && vid === targetViewId;
      setElHidden(vid, !shouldShow, shouldShow ? "block" : "none");
    }
  }

  function renderRouteViews(routePath) {
    if (routingBusy || typeof window === "undefined") return;
    routingBusy = true;
    try {
      var clean = normalizeRoute(routePath);
      if (!isAuthenticatedSession()) {
        enforceUnauthenticatedHome();
        return;
      }
      if (clean === "/") {
        clean = "/POS";
      }
      lastRoute = clean;
      applyAuthenticatedContainers(clean);

      if (window.CheerRoutesVisibility && typeof window.CheerRoutesVisibility.setActiveRoute === "function") {
        var slug = clean.replace(/^\/pos\/?/i, "") || "caisse";
        try { window.CheerRoutesVisibility.setActiveRoute(slug); } catch (_) {}
      }

      if (clean === "/POS/pnl-z" && typeof window.updatePnL === "function") {
        try { window.updatePnL(); } catch (_) {}
      } else if (clean === "/POS/stocks-iot" && typeof window.updateStockView === "function") {
        try { window.updateStockView(); } catch (_) {}
      } else if (clean === "/POS/tickets-qr" && typeof window.updateHistory === "function") {
        try { window.updateHistory(); } catch (_) {}
      } else if (clean === "/POS/couts" && typeof window.updateCostsView === "function") {
        try { window.updateCostsView(); } catch (_) {}
      } else if (clean === "/POS/fiscalite-api" && typeof window.renderFiscalSummary === "function") {
        try { window.renderFiscalSummary(); } catch (_) {}
      } else if (clean === "/POS/holding-kyc" && typeof window.renderHoldingConsole === "function") {
        try { window.renderHoldingConsole(); } catch (_) {}
      }
    } finally {
      routingBusy = false;
    }
  }

  function navigateRoute(targetPath) {
    if (typeof window === "undefined") return "/";
    var clean = normalizeRoute(targetPath);
    if (!isAuthenticatedSession()) {
      enforceUnauthenticatedHome();
      return "/";
    }
    if (clean === "/") {
      clean = "/POS";
    }
    var desiredHash = "#" + clean;
    try {
      if (window.location && window.location.hash !== desiredHash) {
        window.location.hash = desiredHash;
      }
    } catch (_) {}
    renderRouteViews(clean);
    return clean;
  }

  window.renderRoute = renderRouteViews;
  window.navigateRoute = navigateRoute;
  window.CheerPosRouter = Object.freeze({
    normalize: normalizeRoute,
    navigate: navigateRoute,
    render: renderRouteViews,
    currentRoute: function () { return lastRoute; }
  });

  if (typeof window !== "undefined") {
    window.addEventListener("hashchange", function () {
      var rawHash = (window.location && window.location.hash) || "/";
      if (!isAuthenticatedSession()) {
        enforceUnauthenticatedHome();
        return;
      }
      renderRouteViews(rawHash);
    }, { passive: true });
  }
})();
