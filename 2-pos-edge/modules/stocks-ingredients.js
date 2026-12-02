/* Module alimente : 2-pos-edge/modules/router.js, 2-pos-edge/index.html (updateStockView) et cheer_pos_ledger_v163 */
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

  function collectMovements() {
    if (typeof window === "undefined" || !window.localStorage) return [];
    var ledger = safeParse(window.localStorage.getItem(LEDGER_KEY)) || {};
    var groups = [
      Array.isArray(ledger.ingredient_movements) ? ledger.ingredient_movements : [],
      Array.isArray(ledger.product_movements) ? ledger.product_movements : [],
      Array.isArray(ledger.stock_movements) ? ledger.stock_movements : []
    ];

    var totalsBySku = Object.create(null);
    var count = 0;

    for (var g = 0; g < groups.length; g += 1) {
      var list = groups[g];
      for (var i = 0; i < list.length && count < MAX_ENTRIES; i += 1) {
        var m = list[i];
        if (!m || typeof m !== "object") continue;
        var sku = String(m.sku || m.ingredient_sku || m.product_sku || "").trim();
        var delta = toFinite(m.delta_qty);
        if (!sku || delta === 0) continue;
        count += 1;
        if (!totalsBySku[sku]) {
          totalsBySku[sku] = {
            sku: sku,
            name: String(m.name || sku),
            consumed_qty: 0,
            net_delta: 0
          };
        }
        totalsBySku[sku].net_delta = round4(totalsBySku[sku].net_delta + delta);
        if (delta < 0) {
          totalsBySku[sku].consumed_qty = round4(totalsBySku[sku].consumed_qty + Math.abs(delta));
        }
      }
    }

    return Object.keys(totalsBySku).map(function (k) { return totalsBySku[k]; });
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

  window.CheerStocksIngredientsModule = Object.freeze({
    getSummary: collectMovements,
    refreshNow: refreshStockModule
  });

  window.addEventListener("cheer:sale_validated", function () {
    refreshStockModule();
  }, { passive: true });
})();
