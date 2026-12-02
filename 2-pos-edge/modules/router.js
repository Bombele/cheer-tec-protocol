/* Module alimente : 2-pos-edge/index.html, pnl-tickets.js, stocks-ingredients.js et bridge-dom-sync.js */
(function () {
  var VALID_ROUTES = {
    "caisse": "#/POS/caisse",
    "rapport-pnl-z": "#/POS/rapport-pnl-z",
    "stocks-iot-scanners": "#/POS/stocks-iot-scanners",
    "historique-qr": "#/POS/historique-qr",
    "charges-fixes": "#/POS/charges-fixes"
  };
  var activeRouteKey = "caisse";
  var routingLock = false;

  function normalizeRoute(raw) {
    var s = String(raw || "").trim();
    if (!s) return "caisse";
    s = s.replace(/^#\/?POS\//i, "").replace(/^#\/?/, "").split("?")[0].trim();
    if (VALID_ROUTES[s]) return s;
    if (s.indexOf("pnl") !== -1 || s.indexOf("rapport") !== -1) return "rapport-pnl-z";
    if (s.indexOf("stock") !== -1 || s.indexOf("ingredient") !== -1 || s.indexOf("iot") !== -1) return "stocks-iot-scanners";
    if (s.indexOf("hist") !== -1 || s.indexOf("qr") !== -1 || s.indexOf("ticket") !== -1) return "historique-qr";
    if (s.indexOf("charge") !== -1 || s.indexOf("cout") !== -1) return "charges-fixes";
    return "caisse";
  }

  function refreshRouteViews(routeKey) {
    if (typeof window === "undefined") return;
    if (window.CheerOpsLedgerGuard && typeof window.CheerOpsLedgerGuard.sealNow === "function") {
      try { window.CheerOpsLedgerGuard.sealNow(); } catch (_) {}
    }
    if (window.CheerBridgeStorageSync && typeof window.CheerBridgeStorageSync.syncNow === "function") {
      try { window.CheerBridgeStorageSync.syncNow(); } catch (_) {}
    }

    var fns = [];
    if (routeKey === "rapport-pnl-z") fns = ["updatePnL", "updateHistory"];
    else if (routeKey === "stocks-iot-scanners") fns = ["updateStockView"];
    else if (routeKey === "historique-qr") fns = ["updateHistory"];
    else if (routeKey === "charges-fixes") fns = ["updateCostsView", "updatePnL"];
    else fns = ["updatePnL", "updateStockView", "updateHistory"];

    for (var i = 0; i < fns.length; i += 1) {
      var fn = window[fns[i]];
      if (typeof fn === "function") {
        try { fn(); } catch (_) {}
      }
    }
  }

  function navigateTo(rawRoute) {
    if (routingLock) return activeRouteKey;
    if (typeof window === "undefined") return "caisse";
    routingLock = true;
    try {
      var key = normalizeRoute(rawRoute);
      activeRouteKey = key;
      var targetHash = VALID_ROUTES[key] || "#/POS/caisse";
      if (window.location && window.location.hash !== targetHash) {
        try { window.location.hash = targetHash; } catch (_) {}
      }
      refreshRouteViews(key);
      return key;
    } finally {
      routingLock = false;
    }
  }

  window.CheerPosRouter = Object.freeze({
    navigate: navigateTo,
    currentRoute: function () { return activeRouteKey; },
    routes: Object.freeze(Object.assign({}, VALID_ROUTES))
  });

  window.addEventListener("hashchange", function () {
    if (routingLock) return;
    var key = normalizeRoute(window.location ? window.location.hash : "");
    activeRouteKey = key;
    refreshRouteViews(key);
  }, { passive: true });
})();
