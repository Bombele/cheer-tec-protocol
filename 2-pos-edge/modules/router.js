(function () {
  "use strict";

  const ROUTE_ALIAS_MAP = Object.freeze({
    "": "caisse",
    "/": "caisse",
    "#": "caisse",
    "#/": "caisse",
    "caisse": "caisse",
    "#caisse": "caisse",
    "#/caisse": "caisse",
    "#/pos": "caisse",
    "#/pos/caisse": "caisse",
    "pnl": "pnl",
    "#pnl": "pnl",
    "#/pnl": "pnl",
    "#/pos/pnl": "pnl",
    "#/pos/pnl-z": "pnl",
    "#/pos/rapport-pnl-z": "pnl",
    "stocks": "stocks",
    "#stocks": "stocks",
    "#/stocks": "stocks",
    "#/pos/stocks": "stocks",
    "#/pos/stocks-iot": "stocks",
    "#/pos/stocks-iot-scanners": "stocks",
    "holding": "holding",
    "#holding": "holding",
    "#/holding": "holding",
    "#/pos/holding": "holding",
    "#/pos/multi-tenant": "holding"
  });

  const CANONICAL_HASH = Object.freeze({
    caisse: "#/pos/caisse",
    pnl: "#/pos/rapport-pnl-z",
    stocks: "#/pos/stocks-iot",
    holding: "#/pos/holding"
  });

  let isRouting = false;
  let activeRoute = "caisse";

  function resolveRouteKey(rawTarget) {
    const cleaned = String(rawTarget || "").trim().toLowerCase();
    if (ROUTE_ALIAS_MAP[cleaned]) {
      return ROUTE_ALIAS_MAP[cleaned];
    }
    if (cleaned.includes("pnl")) return "pnl";
    if (cleaned.includes("stock") || cleaned.includes("iot")) return "stocks";
    if (cleaned.includes("holding") || cleaned.includes("tenant")) return "holding";
    return "caisse";
  }

  function applyRoute(routeKey, options = {}) {
    if (isRouting) return activeRoute;
    isRouting = true;

    try {
      const normalized = resolveRouteKey(routeKey);
      activeRoute = normalized;

      if (options.updateHash !== false) {
        const targetHash = CANONICAL_HASH[normalized] || "#/pos/caisse";
        if (window.location.hash !== targetHash) {
          try {
            window.history.replaceState(null, "", targetHash);
          } catch (_) {
            window.location.hash = targetHash;
          }
        }
      }

      if (typeof window.switchMainView === "function") {
        window.switchMainView(normalized);
      } else {
        ["caisse", "pnl", "stocks", "holding"].forEach((v) => {
          const sec = document.getElementById("view-" + v);
          const btn = document.getElementById("nav-" + v);
          if (sec) sec.classList.toggle("hidden", v !== normalized);
          if (btn) btn.classList.toggle("active", v === normalized);
        });
      }

      window.dispatchEvent(new CustomEvent("cheer:route_changed", {
        detail: { route: normalized, hash: CANONICAL_HASH[normalized] }
      }));

      return normalized;
    } finally {
      setTimeout(() => {
        isRouting = false;
      }, 15);
    }
  }

  window.addEventListener("hashchange", () => {
    const resolved = resolveRouteKey(window.location.hash);
    if (resolved !== activeRoute) {
      applyRoute(resolved, { updateHash: false });
    }
  });

  window.CheerRouter = Object.freeze({
    navigate: (routeOrHash) => applyRoute(routeOrHash, { updateHash: true }),
    resolve: resolveRouteKey,
    getCurrentRoute: () => activeRoute
  });
})();
