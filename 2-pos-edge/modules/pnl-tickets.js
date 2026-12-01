/* Module alimente : 2-pos-edge/modules/router.js et cheer_pos_ledger_v163 (P&L et tickets) */
(function () {
  var LEDGER_KEY = "cheer_pos_ledger_v163";
  var LEGACY_KEY = "cheer_pos_ledger_v159";
  function readUnifiedLedger() {
    var empty = { sales: [], stock_movements: [], ingredient_movements: [], pnl_entries: [] };
    if (typeof window === "undefined" || !window.localStorage) return empty;
    var raw = window.localStorage.getItem(LEDGER_KEY) || window.localStorage.getItem(LEGACY_KEY);
    if (!raw) return empty;
    try {
      var p = JSON.parse(raw);
      if (!p || typeof p !== "object") return empty;
      var movs = Array.isArray(p.ingredient_movements) ? p.ingredient_movements : (Array.isArray(p.stock_movements) ? p.stock_movements : []);
      return {
        sales: Array.isArray(p.sales) ? p.sales : [],
        stock_movements: Array.isArray(p.stock_movements) ? p.stock_movements : movs,
        ingredient_movements: movs,
        pnl_entries: Array.isArray(p.pnl_entries) ? p.pnl_entries : []
      };
    } catch (_) { return empty; }
  }
  window.renderCheerPnlTicketsModule = function (container, routeKey) {
    if (!container) return;
    var ledger = readUnifiedLedger();
    var sales = ledger.sales;
    var movs = ledger.ingredient_movements;
    var caTtc = sales.reduce(function (a, x) { return a + Number(x && x.total_ttc ? x.total_ttc : 0); }, 0);
    var html = sales.length
      ? sales.slice(0, 12).map(function (s) {
          return "<div style=\"padding:4px 0;border-bottom:1px solid rgba(148,163,184,0.2);\"><strong>" + String((s && s.ticket_id) || "TICKET") + "</strong> • " + Number((s && s.total_ttc) || 0).toFixed(2) + " EUR</div>";
        }).join("")
      : "<div style=\"opacity:0.75;\">Aucune vente enregistrée.</div>";
    container.innerHTML = "<div style=\"padding:12px;\"><div style=\"font-weight:700;margin-bottom:6px;\">Module " + String(routeKey || "pnl").toUpperCase() + " • CHEER-FLAGSHIP-01</div><div>Ventes : <strong>" + sales.length + "</strong> • CA TTC : <strong>" + caTtc.toFixed(2) + " EUR</strong> • Mouvements : <strong>" + movs.length + "</strong></div>" + html + "</div>";
  };
})();
