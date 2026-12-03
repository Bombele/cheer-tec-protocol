/* Module alimente : 2-pos-edge/modules/router.js, 2-pos-edge/index.html (updateStockView), nav-sync.js et cheer_pos_ledger_v163 */
(function () {
  "use strict";

  var LEDGER_KEY = "cheer_pos_ledger_v163";
  var MAX_ENTRIES = 250;
  var refreshingStock = false;

  function safeParse(raw) {
    if (!raw || typeof raw !== "string") return null;
    try {
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function toFinite(val) {
    var n = Number(val);
    return Number.isFinite(n) ? n : 0;
  }

  function round4(val) {
    return Number(toFinite(val).toFixed(4));
  }

  function resolveDelta(m) {
    if (!m || typeof m !== "object") return 0;
    if (m.delta !== undefined && m.delta !== null && m.delta !== "") {
      return toFinite(m.delta);
    }
    if (m.delta_qty !== undefined && m.delta_qty !== null && m.delta_qty !== "") {
      return toFinite(m.delta_qty);
    }
    if (m.qty_used !== undefined && m.qty_used !== null && m.qty_used !== "") {
      return -Math.abs(toFinite(m.qty_used));
    }
    if (m.qty !== undefined && m.qty !== null && m.qty !== "") {
      return -Math.abs(toFinite(m.qty));
    }
    return 0;
  }

  function collectMovements() {
    if (typeof window === "undefined" || !window.localStorage) return [];
    var ledger = safeParse(window.localStorage.getItem(LEDGER_KEY)) || {};
    var groups = [
      { kind: "ING", list: Array.isArray(ledger.ingredient_movements) ? ledger.ingredient_movements : [] },
      { kind: "PRD", list: Array.isArray(ledger.product_movements) ? ledger.product_movements : [] },
      { kind: "STK", list: Array.isArray(ledger.stock_movements) ? ledger.stock_movements : [] }
    ];

    var totalsByCode = Object.create(null);
    var seenKeys = Object.create(null);
    var count = 0;

    for (var g = 0; g < groups.length; g += 1) {
      var kind = groups[g].kind;
      var list = groups[g].list;
      for (var i = 0; i < list.length && count < MAX_ENTRIES; i += 1) {
        var m = list[i];
        if (!m || typeof m !== "object") continue;
        var code = String(m.ingredient_id || m.sku || m.ingredient_sku || m.product_sku || "").trim();
        var delta = resolveDelta(m);
        if (!code || delta === 0) continue;

        var dedupKey = [
          kind,
          String(m.ticket_id || m.id || ""),
          code,
          String(m.timestamp || ""),
          String(delta)
        ].join("|");
        if (seenKeys[dedupKey]) continue;
        seenKeys[dedupKey] = true;

        count += 1;
        if (!totalsByCode[code]) {
          totalsByCode[code] = {
            code: code,
            sku: code,
            name: String(m.name || code),
            consumed_qty: 0,
            net_delta: 0
          };
        }
        totalsByCode[code].net_delta = round4(totalsByCode[code].net_delta + delta);
        if (delta < 0) {
          totalsByCode[code].consumed_qty = round4(totalsByCode[code].consumed_qty + Math.abs(delta));
        }
      }
    }

    return Object.keys(totalsByCode).map(function (k) { return totalsByCode[k]; });
  }

  function getIngredientConsumption() {
    var summary = collectMovements();
    var map = Object.create(null);
    for (var i = 0; i < summary.length; i += 1) {
      var row = summary[i];
      map[row.code] = row.consumed_qty;
    }
    return map;
  }

  function refreshStockModule() {
    if (refreshingStock) return null;
    if (typeof window === "undefined") return null;
    refreshingStock = true;
    try {
      var summary = collectMovements();
      if (typeof window.updateStockView === "function") {
        try { window.updateStockView(); } catch (_) {}
      }
      return summary;
    } finally {
      refreshingStock = false;
    }
  }

  var api = Object.freeze({
    getSummary: collectMovements,
    getIngredientConsumption: getIngredientConsumption,
    refreshNow: refreshStockModule
  });

  window.CheerStocksIngredientsModule = api;
  window.LexWalletModules = window.LexWalletModules || {};
  window.LexWalletModules.stocksIngredients = api;

  window.addEventListener("cheer:sale_validated", function () {
    refreshStockModule();
  }, { passive: true });
})();
