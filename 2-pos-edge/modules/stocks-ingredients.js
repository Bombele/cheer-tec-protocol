/* Module alimente : 2-pos-edge/modules/router.js et cheer_pos_ledger_v163 (mouvements stock par ingredient) */
(function () {
  var LEDGER_KEY = "cheer_pos_ledger_v163";
  var LEGACY_KEY = "cheer_pos_ledger_v159";
  var MAX_MOVS = 300;
  function loadLedger() {
    var base = { sales: [], stock_movements: [], ingredient_movements: [], pnl_entries: [] };
    if (typeof window === "undefined" || !window.localStorage) return base;
    var raw = window.localStorage.getItem(LEDGER_KEY) || window.localStorage.getItem(LEGACY_KEY);
    if (!raw) return base;
    try {
      var d = JSON.parse(raw);
      if (!d || typeof d !== "object") return base;
      return {
        sales: Array.isArray(d.sales) ? d.sales : [],
        stock_movements: Array.isArray(d.stock_movements) ? d.stock_movements : [],
        ingredient_movements: Array.isArray(d.ingredient_movements) ? d.ingredient_movements : [],
        pnl_entries: Array.isArray(d.pnl_entries) ? d.pnl_entries : []
      };
    } catch (_) { return base; }
  }
  function saveLedger(l) {
    if (typeof window === "undefined" || !window.localStorage) return;
    try { window.localStorage.setItem(LEDGER_KEY, JSON.stringify(l)); } catch (_) {}
  }
  window.addEventListener("cheer:sale_validated", function (ev) {
    var det = ev && ev.detail ? ev.detail : {};
    var sale = det.sale || det;
    if (!sale || typeof sale !== "object") return;
    var l = loadLedger();
    var tid = sale.ticket_id || ("TKT-" + Date.now());
    if (!l.sales.some(function (r) { return r && r.ticket_id === tid; })) {
      l.sales.unshift(sale);
      l.sales = l.sales.slice(0, 200);
    }
    var items = Array.isArray(sale.items) ? sale.items : [];
    var rows = [];
    for (var i = 0; i < items.length; i += 1) {
      var it = items[i] || {};
      var qty = Number(it.qty || 1);
      var bom = Array.isArray(it.bom) ? it.bom : [];
      for (var j = 0; j < bom.length; j += 1) {
        var m = bom[j] || {};
        if (!m.sku) continue;
        rows.push({
          ts: sale.created_at || new Date().toISOString(),
          ticket_id: tid,
          product_sku: it.sku || "",
          ingredient_sku: m.sku,
          delta_qty: -(Number(m.qty || 0) * qty)
        });
      }
    }
    if (rows.length > 0) {
      l.ingredient_movements = rows.concat(l.ingredient_movements).slice(0, MAX_MOVS);
      l.stock_movements = rows.concat(l.stock_movements).slice(0, MAX_MOVS);
    }
    saveLedger(l);
  });
  window.renderCheerStocksIngredientsModule = function (container, routeKey) {
    if (!container) return;
    var l = loadLedger();
    var movs = l.ingredient_movements;
    var html = movs.length
      ? movs.slice(0, 15).map(function (m) {
          return "<div style=\"padding:4px 0;border-bottom:1px solid rgba(148,163,184,0.2);\"><strong>" + String(m.ingredient_sku || "ING") + "</strong> • " + Number(m.delta_qty || 0).toFixed(3) + "</div>";
        }).join("")
      : "<div style=\"opacity:0.75;\">Aucun mouvement d'ingrédient.</div>";
    container.innerHTML = "<div style=\"padding:12px;\"><div style=\"font-weight:700;margin-bottom:6px;\">Stocks & Ingrédients (" + String(routeKey || "stocks") + ")</div><div>Mouvements : <strong>" + movs.length + "</strong></div>" + html + "</div>";
  };
})();
