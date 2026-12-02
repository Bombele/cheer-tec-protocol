/* Module alimente : 2-pos-edge/index.html, auth-session.js, nav-sync.js, routes-visibility.js, pnl-tickets.js et stocks-ingredients.js */
(function () {
  "use strict";

  var routingBusy = false;
  var lastRoute = "/POS";

  var ROUTE_ALIASES = Object.freeze({
    "": "/POS",
    "/": "/POS",
    "/pos": "/POS",
    "/pos/hub": "/POS",
    "/pos/caisse": "/POS/caisse",
    "/pos/register": "/POS/caisse",
    "/pos/pnl": "/POS/pnl-z",
    "/pos/pnl-z": "/POS/pnl-z",
    "/pos/rapport": "/POS/pnl-z",
    "/pos/rapport-pnl-z": "/POS/pnl-z",
    "/pos/couts": "/POS/couts",
    "/pos/charges": "/POS/couts",
    "/pos/charges-fixes": "/POS/couts",
    "/pos/factures": "/POS/factures",
    "/pos/paie": "/POS/paie-charges",
    "/pos/paie-charges": "/POS/paie-charges",
    "/pos/stocks": "/POS/stocks-iot",
    "/pos/iot": "/POS/stocks-iot",
    "/pos/stocks-iot": "/POS/stocks-iot",
    "/pos/stocks-iot-scanners": "/POS/stocks-iot",
    "/pos/fournisseurs": "/POS/fournisseurs",
    "/pos/tickets": "/POS/tickets-qr",
    "/pos/tickets-qr": "/POS/tickets-qr",
    "/pos/historique": "/POS/tickets-qr",
    "/pos/historique-qr": "/POS/tickets-qr",
    "/pos/fiscalite": "/POS/fiscalite-api",
    "/pos/fiscalite-api": "/POS/fiscalite-api",
    "/pos/holding": "/POS/holding-kyc",
    "/pos/holding-kyc": "/POS/holding-kyc"
  });

  function normalizeRoute(rawPath) {
    var s = String(rawPath || "").trim();
    if (!s || s === "#" || s === "#/") return "/POS";
    if (s.indexOf("#") === 0) s = s.slice(1);
    if (s.indexOf("http://") === 0 || s.indexOf("https://") === 0) {
      var hashIdx = s.indexOf("#");
      s = hashIdx !== -1 ? s.slice(hashIdx + 1) : "/POS";
    }
    s = s.split("?")[0].trim().toLowerCase();
    if (!s) return "/POS";
    if (s.charAt(0) !== "/") s = "/" + s;
    if (s.length > 1 && s.charAt(s.length - 1) === "/") s = s.slice(0, -1);
    if (ROUTE_ALIASES[s]) return ROUTE_ALIASES[s];
    if (s.indexOf("/pos/") !== 0 && s !== "/pos") {
      var prefixed = "/pos" + s;
      if (ROUTE_ALIASES[prefixed]) return ROUTE_ALIASES[prefixed];
    }
    return s;
  }

  function renderRouteViews(routePath) {
    if (routingBusy || typeof window === "undefined") return;
    routingBusy = true;
    try {
      var clean = normalizeRoute(routePath);
      lastRoute = clean;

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
      }
    } finally {
      routingBusy = false;
    }
  }

  function navigateRoute(targetPath) {
    if (typeof window === "undefined") return "/POS";
    var clean = normalizeRoute(targetPath);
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
      renderRouteViews((window.location && window.location.hash) || "/POS");
    }, { passive: true });
  }
})();
